import type { Ufw1ResponseFrame } from '../ufw1';

export type TransportChannel = 'bridge' | 'webserial' | 'webusb' | 'none';

export interface TransportPortMeta {
  channel: TransportChannel;
  label: string;
  usbVendorId?: number;
  usbProductId?: number;
}

/**
 * 统一设备传输层契约：支持 LocalBridgeTransport（优先）与 WebSerialTransport（独立降级）
 */
export interface IPeekBitTransport {
  readonly channel: TransportChannel;
  readonly isConnected: boolean;
  readonly meta: TransportPortMeta | null;

  connect(): Promise<TransportPortMeta>;
  disconnect(): Promise<void>;

  /**
   * 发送一条 UFW1 命令并等待匹配 seq 的响应（单在途串行执行）
   */
  request(
    cmd: number,
    payload?: Uint8Array,
    timeoutMs?: number,
  ): Promise<Ufw1ResponseFrame>;
}
