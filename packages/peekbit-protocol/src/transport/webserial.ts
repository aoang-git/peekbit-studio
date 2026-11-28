import {
  decodeUfw1WireFrame,
  encodeUfw1WireFrame,
  parseUfw1Response,
  type Ufw1ResponseFrame,
} from '../ufw1';
import type { IPeekBitTransport, TransportPortMeta } from './types';

/**
 * 最小化的 Web Serial 类型声明，避免在纯 TS 协议包中引入 DOM lib 依赖
 */
interface SerialPortFilterLike {
  usbVendorId?: number;
  usbProductId?: number;
}

interface SerialPortInfoLike {
  usbVendorId?: number;
  usbProductId?: number;
}

interface SerialPortLike {
  readonly readable: ReadableStream<Uint8Array> | null;
  readonly writable: WritableStream<Uint8Array> | null;
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  getInfo(): SerialPortInfoLike;
}

interface SerialConnectEventLike {
  target?: SerialPortLike | null;
  port?: SerialPortLike | null;
}

interface NavigatorSerialLike {
  requestPort(options?: { filters?: SerialPortFilterLike[] }): Promise<SerialPortLike>;
  getPorts(): Promise<SerialPortLike[]>;
  addEventListener?(
    type: 'connect' | 'disconnect',
    listener: (ev: SerialConnectEventLike) => void,
  ): void;
  removeEventListener?(
    type: 'connect' | 'disconnect',
    listener: (ev: SerialConnectEventLike) => void,
  ): void;
}

function portMatchesFilter(
  port: SerialPortLike,
  filter?: SerialPortFilterLike,
): boolean {
  if (!filter) return true;
  const info = port.getInfo ? port.getInfo() : {};
  if (filter.usbVendorId !== undefined && info.usbVendorId !== filter.usbVendorId) {
    return false;
  }
  if (filter.usbProductId !== undefined && info.usbProductId !== filter.usbProductId) {
    return false;
  }
  return true;
}

function portMatchesAnyFilter(
  port: SerialPortLike,
  filters: SerialPortFilterLike[],
): boolean {
  if (filters.length === 0) return true;
  return filters.some((f) => portMatchesFilter(port, f));
}

function getNavigatorSerial(): NavigatorSerialLike | null {
  const nav = (globalThis as { navigator?: { serial?: NavigatorSerialLike } }).navigator;
  return nav?.serial ?? null;
}

export interface WebSerialTransportOptions {
  baudRate?: number;
  filters?: SerialPortFilterLike[];
}

/**
 * Chrome / Edge Web Serial 直连传输实现（完全脱离 peekbit-daemon 独立运行）。
 * - 严格串行化在途请求
 * - 发送前清理陈旧 RX 并前置 0x00 COBS 定界符
 */
export class WebSerialTransport implements IPeekBitTransport {
  readonly channel = 'webserial' as const;
  private port: SerialPortLike | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private rxBuffer: number[] = [];
  private seq = 1;
  private inFlight: Promise<unknown> = Promise.resolve();
  private _meta: TransportPortMeta | null = null;
  private readonly baudRate: number;
  private readonly filters: SerialPortFilterLike[];

  constructor(options: WebSerialTransportOptions = {}) {
    this.baudRate = options.baudRate ?? 115200;
    this.filters = options.filters ?? [{ usbVendorId: 0x36b7 }];
  }

  static isSupported(): boolean {
    return getNavigatorSerial() !== null;
  }

  get isConnected(): boolean {
    return this.port !== null && this.writer !== null && this.reader !== null;
  }

  get meta(): TransportPortMeta | null {
    return this._meta;
  }

  async connect(): Promise<TransportPortMeta> {
    const serial = getNavigatorSerial();
    if (!serial) {
      throw new Error('当前浏览器不支持 Web Serial，请使用 Chrome 或 Edge');
    }
    if (this.port) {
      await this.disconnect();
    }

    let selectedPort: SerialPortLike;
    try {
      selectedPort = await serial.requestPort(
        this.filters.length > 0 ? { filters: this.filters } : undefined,
      );
    } catch (err) {
      // 若过滤条件下未选到（或用户取消），明确抛出中文提示
      if (err instanceof Error && err.name === 'NotFoundError') {
        throw new Error('未选择串口设备');
      }
      throw err;
    }

    return this.openPort(selectedPort);
  }

  /**
   * 尝试静默连接已授权过的串口（无需用户弹窗）：
   * - 传入 filter 时按指定 VID/PID 精确匹配（例如 Bootloader PID）
   * - 未传 filter 时匹配构造函数的默认 filters
   */
  async connectAuthorized(
    filter?: SerialPortFilterLike,
  ): Promise<TransportPortMeta | null> {
    const serial = getNavigatorSerial();
    if (!serial || typeof serial.getPorts !== 'function') {
      return null;
    }
    const ports = await serial.getPorts();
    const matched = filter
      ? ports.find((p) => portMatchesFilter(p, filter))
      : ports.find((p) => portMatchesAnyFilter(p, this.filters));
    if (!matched) {
      return null;
    }
    if (this.port) {
      await this.disconnect();
    }
    return this.openPortWithRetry(matched, 4, 150);
  }

  /**
   * 监听串口重新枚举上线（结合 connect 事件与短周期 getPorts 轮询），
   * 在超时内自动连接已授权的目标 VID/PID（典型用于 App -> Bootloader 或烧录后重启回 App）。
   */
  async waitForAuthorizedPort(
    filter: SerialPortFilterLike,
    timeoutMs = 2600,
  ): Promise<TransportPortMeta | null> {
    const serial = getNavigatorSerial();
    if (!serial || typeof serial.getPorts !== 'function') {
      return null;
    }

    const tryFind = async (): Promise<SerialPortLike | null> => {
      try {
        const ports = await serial.getPorts();
        return ports.find((p) => portMatchesFilter(p, filter)) ?? null;
      } catch {
        return null;
      }
    };

    // 先检查是否已上线
    let targetPort = await tryFind();
    if (!targetPort) {
      targetPort = await new Promise<SerialPortLike | null>((resolve) => {
        let settled = false;
        let pollTimer: ReturnType<typeof setInterval> | undefined;
        let expireTimer: ReturnType<typeof setTimeout> | undefined;

        const finish = (port: SerialPortLike | null) => {
          if (settled) return;
          settled = true;
          if (pollTimer !== undefined) clearInterval(pollTimer);
          if (expireTimer !== undefined) clearTimeout(expireTimer);
          serial.removeEventListener?.('connect', onConnect);
          resolve(port);
        };

        const onConnect = (ev: SerialConnectEventLike) => {
          const candidate = ev.port ?? ev.target ?? null;
          if (candidate && portMatchesFilter(candidate, filter)) {
            finish(candidate);
            return;
          }
          void tryFind().then((found) => {
            if (found) finish(found);
          });
        };

        serial.addEventListener?.('connect', onConnect);
        pollTimer = setInterval(() => {
          void tryFind().then((found) => {
            if (found) finish(found);
          });
        }, 120);
        expireTimer = setTimeout(() => finish(null), timeoutMs);
      });
    }

    if (!targetPort) {
      return null;
    }
    if (this.port) {
      await this.disconnect();
    }
    try {
      return await this.openPortWithRetry(targetPort, 5, 140);
    } catch {
      return null;
    }
  }

  private async openPortWithRetry(
    selectedPort: SerialPortLike,
    maxAttempts: number,
    delayMs: number,
  ): Promise<TransportPortMeta> {
    let lastErr: unknown;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await this.openPort(selectedPort);
      } catch (err) {
        lastErr = err;
        if (attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, delayMs));
        }
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error('打开已授权串口失败');
  }

  private async openPort(selectedPort: SerialPortLike): Promise<TransportPortMeta> {
    await selectedPort.open({ baudRate: this.baudRate });
    if (!selectedPort.readable || !selectedPort.writable) {
      await selectedPort.close().catch(() => {});
      throw new Error('串口流不可用，请检查设备是否被其他程序占用');
    }

    this.port = selectedPort;
    this.reader = selectedPort.readable.getReader();
    this.writer = selectedPort.writable.getWriter();
    this.rxBuffer = [];

    const info = selectedPort.getInfo ? selectedPort.getInfo() : {};
    const vidPid =
      info.usbVendorId !== undefined
        ? ` (${info.usbVendorId.toString(16).toUpperCase().padStart(4, '0')}:${(info.usbProductId ?? 0).toString(16).toUpperCase().padStart(4, '0')})`
        : '';

    this._meta = {
      channel: 'webserial',
      label: `Web Serial${vidPid}`,
      usbVendorId: info.usbVendorId,
      usbProductId: info.usbProductId,
    };
    return this._meta;
  }

  async disconnect(): Promise<void> {
    const reader = this.reader;
    const writer = this.writer;
    const port = this.port;

    this.reader = null;
    this.writer = null;
    this.port = null;
    this._meta = null;
    this.rxBuffer = [];

    if (reader) {
      await reader.cancel().catch(() => {});
      try {
        reader.releaseLock();
      } catch {
        // 忽略释放异常
      }
    }
    if (writer) {
      await writer.close().catch(() => {});
      try {
        writer.releaseLock();
      } catch {
        // 忽略释放异常
      }
    }
    if (port) {
      await port.close().catch(() => {});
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
    if (!this.writer || !this.reader) {
      throw new Error('串口尚未连接');
    }

    const seq = this.nextSeq();
    const wire = encodeUfw1WireFrame(cmd, seq, payload);

    // 发送前清理陈旧 RX 缓存并前置 0x00 定界符
    this.rxBuffer = [];
    const tx = new Uint8Array(wire.length + 1);
    tx[0] = 0x00;
    tx.set(wire, 1);

    await this.writer.write(tx);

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
    if (!this.reader) {
      throw new Error('串口读取流已关闭');
    }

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
      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        throw new Error('读取设备响应超时');
      }

      const chunk = await this.readWithTimeout(remaining);
      if (chunk.done) {
        throw new Error('串口连接已断开');
      }
      if (chunk.value && chunk.value.length > 0) {
        for (let i = 0; i < chunk.value.length; i++) {
          this.rxBuffer.push(chunk.value[i]);
        }
        const found = extract();
        if (found) return found;
      }
    }
  }

  private async readWithTimeout(
    timeoutMs: number,
  ): Promise<ReadableStreamReadResult<Uint8Array>> {
    if (!this.reader) {
      throw new Error('串口读取流已关闭');
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        this.reader.read(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('串口读取超时')), timeoutMs);
        }),
      ]);
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  }
}
