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

interface NavigatorSerialLike {
  requestPort(options?: { filters?: SerialPortFilterLike[] }): Promise<SerialPortLike>;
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
