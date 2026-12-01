import {
  decodeUfw1WireFrame,
  encodeUfw1WireFrame,
  parseUfw1Response,
  type Ufw1ResponseFrame,
} from '../ufw1';
import type { IPeekBitTransport, TransportPortMeta } from './types';

/**
 * 最小化的 WebUSB 类型声明，避免在纯 TS 协议包中引入 DOM/WebUSB lib 依赖
 */
interface UsbDeviceFilterLike {
  vendorId?: number;
  productId?: number;
}

interface UsbEndpointLike {
  endpointNumber: number;
  direction: 'in' | 'out';
  type: 'bulk' | 'interrupt' | 'isochronous';
  packetSize?: number;
}

interface UsbAlternateInterfaceLike {
  alternateSetting: number;
  interfaceClass: number;
  interfaceSubclass: number;
  interfaceProtocol: number;
  endpoints: UsbEndpointLike[];
}

interface UsbInterfaceLike {
  interfaceNumber: number;
  alternate: UsbAlternateInterfaceLike;
  alternates: UsbAlternateInterfaceLike[];
}

interface UsbConfigurationLike {
  configurationValue: number;
  interfaces: UsbInterfaceLike[];
}

interface UsbInTransferResultLike {
  status: 'ok' | 'stall' | 'babble';
  data?: DataView;
}

interface UsbOutTransferResultLike {
  status: 'ok' | 'stall' | 'babble';
  bytesWritten: number;
}

interface UsbDeviceLike {
  vendorId: number;
  productId: number;
  productName?: string;
  opened: boolean;
  configuration: UsbConfigurationLike | null;
  configurations?: UsbConfigurationLike[];
  open(): Promise<void>;
  close(): Promise<void>;
  selectConfiguration(configurationValue: number): Promise<void>;
  claimInterface(interfaceNumber: number): Promise<void>;
  releaseInterface(interfaceNumber: number): Promise<void>;
  controlTransferOut(
    setup: {
      requestType: 'standard' | 'class' | 'vendor';
      recipient: 'device' | 'interface' | 'endpoint' | 'other';
      request: number;
      value: number;
      index: number;
    },
    data?: Uint8Array | ArrayBuffer,
  ): Promise<UsbOutTransferResultLike>;
  transferIn(endpointNumber: number, length: number): Promise<UsbInTransferResultLike>;
  transferOut(endpointNumber: number, data: Uint8Array | ArrayBuffer): Promise<UsbOutTransferResultLike>;
  clearHalt?(direction: 'in' | 'out', endpointNumber: number): Promise<void>;
}

interface UsbConnectionEventLike {
  device?: UsbDeviceLike | null;
}

interface NavigatorUsbLike {
  requestDevice(options: { filters: UsbDeviceFilterLike[] }): Promise<UsbDeviceLike>;
  getDevices(): Promise<UsbDeviceLike[]>;
  addEventListener?(
    type: 'connect' | 'disconnect',
    listener: (ev: UsbConnectionEventLike) => void,
  ): void;
  removeEventListener?(
    type: 'connect' | 'disconnect',
    listener: (ev: UsbConnectionEventLike) => void,
  ): void;
}

export interface WebUsbPortFilter {
  usbVendorId?: number;
  usbProductId?: number;
}

export interface WebUsbCdcTransportOptions {
  baudRate?: number;
  filters?: WebUsbPortFilter[];
}

function getNavigatorUsb(): NavigatorUsbLike | null {
  const nav = (globalThis as { navigator?: { usb?: NavigatorUsbLike } }).navigator;
  return nav?.usb && typeof nav.usb.requestDevice === 'function' ? nav.usb : null;
}

function toUsbFilters(filters: WebUsbPortFilter[]): UsbDeviceFilterLike[] {
  return filters.map((f) => {
    const out: UsbDeviceFilterLike = {};
    if (f.usbVendorId !== undefined) out.vendorId = f.usbVendorId;
    if (f.usbProductId !== undefined) out.productId = f.usbProductId;
    return out;
  });
}

function deviceMatchesFilter(device: UsbDeviceLike, filter?: WebUsbPortFilter): boolean {
  if (!filter) return true;
  if (filter.usbVendorId !== undefined && device.vendorId !== filter.usbVendorId) {
    return false;
  }
  if (filter.usbProductId !== undefined && device.productId !== filter.usbProductId) {
    return false;
  }
  return true;
}

function deviceMatchesAnyFilter(device: UsbDeviceLike, filters: WebUsbPortFilter[]): boolean {
  if (filters.length === 0) return true;
  return filters.some((f) => deviceMatchesFilter(device, f));
}

function buildLineCodingPayload(baudRate: number): Uint8Array {
  const buf = new Uint8Array(7);
  const view = new DataView(buf.buffer);
  view.setUint32(0, baudRate, true);
  buf[4] = 0; // 1 stop bit
  buf[5] = 0; // no parity
  buf[6] = 8; // 8 data bits
  return buf;
}

/**
 * Android Chrome / WebUSB CDC-ACM 直连传输实现（零固件改动，与桌面 Web Serial 共用同一套 UFW1/COBS 字节流）。
 * - 自动查找 CDC Control (0x02) 与 CDC Data (0x0A) 接口的 Bulk IN/OUT 端点
 * - 打开时下发标准 CDC-ACM SET_LINE_CODING + SET_CONTROL_LINE_STATE (DTR|RTS)
 * - 严格串行化在途请求，支持 App <-> Bootloader 切口自动重连
 */
export class WebUsbCdcTransport implements IPeekBitTransport {
  readonly channel = 'webusb' as const;
  private device: UsbDeviceLike | null = null;
  private claimedInterfaces: number[] = [];
  private epIn = 0;
  private epOut = 0;
  private epInPacketSize = 64;
  private epOutPacketSize = 64;
  private rxBuffer: number[] = [];
  private readWaiter: {
    resolve: () => void;
    reject: (err: Error) => void;
  } | null = null;
  private readLoopError: Error | null = null;
  private closing = false;
  private seq = 1;
  private inFlight: Promise<unknown> = Promise.resolve();
  private _meta: TransportPortMeta | null = null;
  private readonly baudRate: number;
  private readonly filters: WebUsbPortFilter[];

  constructor(options: WebUsbCdcTransportOptions = {}) {
    this.baudRate = options.baudRate ?? 115200;
    this.filters = options.filters ?? [{ usbVendorId: 0x36b7 }];
  }

  static isSupported(): boolean {
    return getNavigatorUsb() !== null;
  }

  get isConnected(): boolean {
    return this.device !== null && this.device.opened && this.epIn > 0 && this.epOut > 0 && !this.closing;
  }

  get meta(): TransportPortMeta | null {
    return this._meta;
  }

  async connect(): Promise<TransportPortMeta> {
    const usb = getNavigatorUsb();
    if (!usb) {
      throw new Error('当前浏览器不支持 WebUSB，请使用 Android Chrome 或桌面 Chrome / Edge');
    }
    if (this.device) {
      await this.disconnect();
    }

    let selected: UsbDeviceLike;
    try {
      selected = await usb.requestDevice({
        filters: toUsbFilters(this.filters),
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'NotFoundError') {
        throw new Error('未选择 USB 设备');
      }
      throw err;
    }

    return this.openDevice(selected);
  }

  async connectAuthorized(filter?: WebUsbPortFilter): Promise<TransportPortMeta | null> {
    const usb = getNavigatorUsb();
    if (!usb || typeof usb.getDevices !== 'function') {
      return null;
    }
    const devices = await usb.getDevices();
    const matched = filter
      ? devices.find((d) => deviceMatchesFilter(d, filter))
      : devices.find((d) => deviceMatchesAnyFilter(d, this.filters));
    if (!matched) {
      return null;
    }
    if (this.device) {
      await this.disconnect();
    }
    return this.openDeviceWithRetry(matched, 4, 150);
  }

  async waitForAuthorizedPort(
    filter: WebUsbPortFilter,
    timeoutMs = 2600,
  ): Promise<TransportPortMeta | null> {
    const usb = getNavigatorUsb();
    if (!usb || typeof usb.getDevices !== 'function') {
      return null;
    }

    const tryFind = async (): Promise<UsbDeviceLike | null> => {
      try {
        const devices = await usb.getDevices();
        return devices.find((d) => deviceMatchesFilter(d, filter)) ?? null;
      } catch {
        return null;
      }
    };

    let target = await tryFind();
    if (!target) {
      target = await new Promise<UsbDeviceLike | null>((resolve) => {
        let settled = false;
        let pollTimer: ReturnType<typeof setInterval> | undefined;
        let expireTimer: ReturnType<typeof setTimeout> | undefined;

        const finish = (dev: UsbDeviceLike | null) => {
          if (settled) return;
          settled = true;
          if (pollTimer !== undefined) clearInterval(pollTimer);
          if (expireTimer !== undefined) clearTimeout(expireTimer);
          usb.removeEventListener?.('connect', onConnect);
          resolve(dev);
        };

        const onConnect = (ev: UsbConnectionEventLike) => {
          const candidate = ev.device ?? null;
          if (candidate && deviceMatchesFilter(candidate, filter)) {
            finish(candidate);
            return;
          }
          void tryFind().then((found) => {
            if (found) finish(found);
          });
        };

        usb.addEventListener?.('connect', onConnect);
        pollTimer = setInterval(() => {
          void tryFind().then((found) => {
            if (found) finish(found);
          });
        }, 120);
        expireTimer = setTimeout(() => finish(null), timeoutMs);
      });
    }

    if (!target) {
      return null;
    }
    if (this.device) {
      await this.disconnect();
    }
    try {
      return await this.openDeviceWithRetry(target, 5, 160);
    } catch {
      return null;
    }
  }

  private async openDeviceWithRetry(
    selected: UsbDeviceLike,
    maxAttempts: number,
    delayMs: number,
  ): Promise<TransportPortMeta> {
    let lastErr: unknown;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await this.openDevice(selected);
      } catch (err) {
        lastErr = err;
        if (attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, delayMs));
        }
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error('打开已授权 USB 设备失败');
  }

  private async openDevice(selected: UsbDeviceLike): Promise<TransportPortMeta> {
    if (!selected.opened) {
      await selected.open();
    }

    if (!selected.configuration) {
      const cfgValue = selected.configurations?.[0]?.configurationValue ?? 1;
      await selected.selectConfiguration(cfgValue);
    }

    const interfaces = selected.configuration?.interfaces ?? [];
    let controlIfaceNum: number | null = null;
    let dataIfaceNum: number | null = null;
    let epIn: UsbEndpointLike | null = null;
    let epOut: UsbEndpointLike | null = null;

    for (const iface of interfaces) {
      const alt = iface.alternate ?? iface.alternates?.[0];
      if (!alt) continue;
      if (alt.interfaceClass === 0x02 && controlIfaceNum === null) {
        controlIfaceNum = iface.interfaceNumber;
      }
      const bulkIn = alt.endpoints.find((e) => e.type === 'bulk' && e.direction === 'in');
      const bulkOut = alt.endpoints.find((e) => e.type === 'bulk' && e.direction === 'out');
      if (bulkIn && bulkOut && (alt.interfaceClass === 0x0a || dataIfaceNum === null)) {
        dataIfaceNum = iface.interfaceNumber;
        epIn = bulkIn;
        epOut = bulkOut;
      }
    }

    if (dataIfaceNum === null || !epIn || !epOut) {
      await selected.close().catch(() => {});
      throw new Error('未在 USB 设备上找到 CDC-ACM 批量读写端点');
    }

    const claimed: number[] = [];
    try {
      if (controlIfaceNum !== null && controlIfaceNum !== dataIfaceNum) {
        await selected.claimInterface(controlIfaceNum);
        claimed.push(controlIfaceNum);
      }
      await selected.claimInterface(dataIfaceNum);
      claimed.push(dataIfaceNum);
    } catch (err) {
      for (const n of claimed) {
        await selected.releaseInterface(n).catch(() => {});
      }
      await selected.close().catch(() => {});
      throw new Error(
        err instanceof Error
          ? `无法占用 USB CDC 接口：${err.message}`
          : '无法占用 USB CDC 接口，请确认未连接其他串口工具',
      );
    }

    const ctrlIndex = controlIfaceNum ?? dataIfaceNum;
    // 发送标准 CDC-ACM SET_LINE_CODING (0x20) 与 SET_CONTROL_LINE_STATE (0x22, DTR|RTS)
    try {
      await selected.controlTransferOut(
        {
          requestType: 'class',
          recipient: 'interface',
          request: 0x20,
          value: 0,
          index: ctrlIndex,
        },
        buildLineCodingPayload(this.baudRate),
      );
    } catch {
      // 部分精简 Bootloader 忽略波特率配置，允许继续
    }
    try {
      await selected.controlTransferOut({
        requestType: 'class',
        recipient: 'interface',
        request: 0x22,
        value: 0x03, // DTR=1, RTS=1
        index: ctrlIndex,
      });
    } catch {
      // 忽略不支持 DTR/RTS 控制的设备
    }

    this.device = selected;
    this.claimedInterfaces = claimed;
    this.epIn = epIn.endpointNumber;
    this.epOut = epOut.endpointNumber;
    this.epInPacketSize = epIn.packetSize && epIn.packetSize > 0 ? epIn.packetSize : 64;
    this.epOutPacketSize = epOut.packetSize && epOut.packetSize > 0 ? epOut.packetSize : 64;
    this.rxBuffer = [];
    this.readLoopError = null;
    this.closing = false;

    const vidPid = ` (${selected.vendorId.toString(16).toUpperCase().padStart(4, '0')}:${selected.productId.toString(16).toUpperCase().padStart(4, '0')})`;
    this._meta = {
      channel: 'webusb',
      label: `WebUSB CDC${vidPid}`,
      usbVendorId: selected.vendorId,
      usbProductId: selected.productId,
    };

    this.startReadLoop(selected, this.epIn, Math.max(64, this.epInPacketSize * 4));
    return this._meta;
  }

  private startReadLoop(device: UsbDeviceLike, epIn: number, readLen: number): void {
    const loop = async () => {
      while (!this.closing && this.device === device && device.opened) {
        try {
          const res = await device.transferIn(epIn, readLen);
          if (this.closing || this.device !== device) break;
          if (res.status === 'stall') {
            await device.clearHalt?.('in', epIn).catch(() => {});
            continue;
          }
          if (res.data && res.data.byteLength > 0) {
            const bytes = new Uint8Array(
              res.data.buffer,
              res.data.byteOffset,
              res.data.byteLength,
            );
            for (let i = 0; i < bytes.length; i++) {
              this.rxBuffer.push(bytes[i]);
            }
            if (this.readWaiter) {
              const waiter = this.readWaiter;
              this.readWaiter = null;
              waiter.resolve();
            }
          }
        } catch (err) {
          if (this.closing || this.device !== device) break;
          const error =
            err instanceof Error ? err : new Error('WebUSB 读取连接已断开');
          this.readLoopError = error;
          if (this.readWaiter) {
            const waiter = this.readWaiter;
            this.readWaiter = null;
            waiter.reject(error);
          }
          break;
        }
      }
    };
    void loop();
  }

  async disconnect(): Promise<void> {
    this.closing = true;
    const device = this.device;
    const claimed = this.claimedInterfaces;

    this.device = null;
    this.claimedInterfaces = [];
    this.epIn = 0;
    this.epOut = 0;
    this._meta = null;
    this.rxBuffer = [];

    if (this.readWaiter) {
      const waiter = this.readWaiter;
      this.readWaiter = null;
      waiter.reject(new Error('USB 连接已断开'));
    }

    if (device) {
      for (const ifaceNum of claimed) {
        await device.releaseInterface(ifaceNum).catch(() => {});
      }
      await device.close().catch(() => {});
    }
  }

  request(
    cmd: number,
    payload: Uint8Array = new Uint8Array(0),
    timeoutMs = 2000,
  ): Promise<Ufw1ResponseFrame> {
    const task = this.inFlight.then(() =>
      this.executeRequest(cmd, payload, timeoutMs),
    );
    this.inFlight = task.catch(() => {});
    return task;
  }

  private nextSeq(): number {
    const current = this.seq;
    this.seq = (this.seq + 1) & 0xffff;
    if (this.seq === 0) this.seq = 1;
    return current;
  }

  private async executeRequest(
    cmd: number,
    payload: Uint8Array,
    timeoutMs: number,
  ): Promise<Ufw1ResponseFrame> {
    if (!this.device || !this.device.opened || !this.epOut || !this.epIn) {
      throw new Error('USB 设备尚未连接');
    }

    const seq = this.nextSeq();
    const wire = encodeUfw1WireFrame(cmd, seq, payload);

    // 发送前清理陈旧 RX 缓存并前置 0x00 定界符
    this.rxBuffer = [];
    const tx = new Uint8Array(wire.length + 1);
    tx[0] = 0x00;
    tx.set(wire, 1);

    const outRes = await this.device.transferOut(this.epOut, tx);
    if (outRes.status === 'stall') {
      await this.device.clearHalt?.('out', this.epOut).catch(() => {});
      throw new Error('USB 发送端点 STALL');
    }
    // 恰好为满包整数倍时补发零长度包（ZLP），确保部分 USB CDC 固件立即触发接收完成
    if (tx.length > 0 && tx.length % this.epOutPacketSize === 0) {
      await this.device.transferOut(this.epOut, new Uint8Array(0)).catch(() => {});
    }

    const deadline = Date.now() + timeoutMs;
    while (true) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        throw new Error(`设备通信超时（cmd=0x${cmd.toString(16)}, seq=${seq}）`);
      }

      const rawPacket = await this.readNextZeroDelimitedFrame(remaining);
      if (rawPacket.length === 0) continue;

      try {
        const frame = decodeUfw1WireFrame(rawPacket);
        const resp = parseUfw1Response(frame);
        if (resp.seq === seq && resp.requestCmd === (cmd & 0x7f)) {
          return resp;
        }
      } catch {
        // 忽略残帧噪声，继续等待目标响应直至超时
      }
    }
  }

  private async readNextZeroDelimitedFrame(timeoutMs: number): Promise<Uint8Array> {
    const extract = (): Uint8Array | null => {
      const zeroIdx = this.rxBuffer.indexOf(0x00);
      if (zeroIdx === -1) return null;
      const packet = this.rxBuffer.slice(0, zeroIdx + 1);
      this.rxBuffer = this.rxBuffer.slice(zeroIdx + 1);
      return new Uint8Array(packet);
    };

    const existing = extract();
    if (existing) return existing;

    const deadline = Date.now() + timeoutMs;
    while (true) {
      if (this.readLoopError) {
        throw this.readLoopError;
      }
      if (!this.isConnected) {
        throw new Error('USB 连接已断开');
      }
      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        throw new Error('读取设备响应超时');
      }

      await this.waitForData(remaining);
      const found = extract();
      if (found) return found;
    }
  }

  private waitForData(timeoutMs: number): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const cleanup = () => {
        if (timer !== undefined) clearTimeout(timer);
        if (this.readWaiter?.resolve === onResolve) {
          this.readWaiter = null;
        }
      };
      const onResolve = () => {
        cleanup();
        resolve();
      };
      const onReject = (err: Error) => {
        cleanup();
        reject(err);
      };
      this.readWaiter = { resolve: onResolve, reject: onReject };
      timer = setTimeout(() => {
        onReject(new Error('USB 读取超时'));
      }, timeoutMs);
    });
  }
}
