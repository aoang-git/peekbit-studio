import { parseUfw1Response, decodeUfw1WireFrame, encodeUfw1WireFrame, type Ufw1ResponseFrame } from '../ufw1';
import type { IPeekBitTransport, TransportPortMeta } from './types';

export const DEFAULT_LOCAL_BRIDGE_BASE_URL = 'http://127.0.0.1:17307';

export interface LocalBridgeHealth {
  ok: boolean;
  version?: string;
  connectedBoardId?: string;
  portName?: string;
}

/**
 * 探测 peekbit-daemon 本地桥接是否在线（超时 450 ms，避免阻塞纯 Web Serial 降级）
 */
export async function probeLocalBridge(
  baseUrl = DEFAULT_LOCAL_BRIDGE_BASE_URL,
  timeoutMs = 450,
): Promise<LocalBridgeHealth> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${baseUrl}/api/v1/health`, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!res.ok) return { ok: false };
    const data = (await res.json()) as Partial<LocalBridgeHealth>;
    return {
      ok: true,
      version: data.version,
      connectedBoardId: data.connectedBoardId,
      portName: data.portName,
    };
  } catch {
    return { ok: false };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 本地桥接传输层（当检测到 peekbit-daemon 在线时启用，通过 HTTP 代理 UFW1 帧）
 */
export class LocalBridgeTransport implements IPeekBitTransport {
  readonly channel = 'bridge' as const;
  private _connected = false;
  private _meta: TransportPortMeta | null = null;
  private seq = 1;
  private readonly baseUrl: string;

  constructor(baseUrl = DEFAULT_LOCAL_BRIDGE_BASE_URL) {
    this.baseUrl = baseUrl;
  }

  get isConnected(): boolean {
    return this._connected;
  }

  get meta(): TransportPortMeta | null {
    return this._meta;
  }

  async connect(): Promise<TransportPortMeta> {
    const health = await probeLocalBridge(this.baseUrl, 1200);
    if (!health.ok) {
      throw new Error('未检测到本地 peekbit-daemon 后台服务');
    }
    this._connected = true;
    this._meta = {
      channel: 'bridge',
      label: health.portName ? `后台桥接 · ${health.portName}` : '后台桥接 · 本地守护',
    };
    return this._meta;
  }

  async disconnect(): Promise<void> {
    this._connected = false;
    this._meta = null;
  }

  async request(
    cmd: number,
    payload: Uint8Array = new Uint8Array(0),
    timeoutMs = 3000,
  ): Promise<Ufw1ResponseFrame> {
    if (!this._connected) {
      throw new Error('本地桥接尚未连接');
    }
    const seq = this.seq;
    this.seq = (this.seq + 1) & 0xffff || 1;

    const wire = encodeUfw1WireFrame(cmd, seq, payload);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/device/ufw1`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: new Uint8Array(wire),
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`本地桥接请求失败（HTTP ${res.status}）`);
      }
      const respBytes = new Uint8Array(await res.arrayBuffer());
      const frame = decodeUfw1WireFrame(respBytes);
      return parseUfw1Response(frame);
    } finally {
      clearTimeout(timer);
    }
  }
}
