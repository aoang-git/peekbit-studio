import { useCallback, useRef, useState } from 'react';
import {
  LocalBridgeTransport,
  PeekBitClient,
  WebSerialTransport,
  probeLocalBridge,
  type AgentPreviewOptions,
  type BoardManifest,
  type DeviceReadbackConfig,
  type FlashProgress,
  type HandshakeResult,
  type IPeekBitTransport,
  type SyncAppearancePayload,
  type TransportChannel,
} from '@peekbit/protocol';

export interface DeviceSessionState {
  status: 'disconnected' | 'connecting' | 'connected' | 'error';
  channel: TransportChannel;
  statusText: string;
  handshake: HandshakeResult | null;
  flashProgress: FlashProgress | null;
  waitingBootPort: boolean;
  errorText: string | null;
}

export function useDeviceSession() {
  const transportRef = useRef<IPeekBitTransport | null>(null);
  const clientRef = useRef<PeekBitClient | null>(null);
  const bootPortResolverRef = useRef<(() => void) | null>(null);
  const bootPortRejecterRef = useRef<((err: Error) => void) | null>(null);

  const [state, setState] = useState<DeviceSessionState>({
    status: 'disconnected',
    channel: 'none',
    statusText: '未连接串口',
    handshake: null,
    flashProgress: null,
    waitingBootPort: false,
    errorText: null,
  });

  const disconnect = useCallback(async () => {
    if (transportRef.current) {
      await transportRef.current.disconnect().catch(() => {});
    }
    transportRef.current = null;
    clientRef.current = null;
    setState((prev) => ({
      ...prev,
      status: 'disconnected',
      channel: 'none',
      statusText: '未连接串口',
      handshake: null,
      waitingBootPort: false,
      errorText: null,
    }));
  }, []);

  /**
   * 双通道连接：优先探测 peekbit-daemon 本地桥接，不在线则降级为 Web Serial 直连
   */
  const connect = useCallback(async (): Promise<HandshakeResult | null> => {
    setState((prev) => ({
      ...prev,
      status: 'connecting',
      statusText: '正在探测设备通道…',
      errorText: null,
    }));

    try {
      if (transportRef.current) {
        await transportRef.current.disconnect().catch(() => {});
      }

      const bridgeHealth = await probeLocalBridge();
      let transport: IPeekBitTransport;

      if (bridgeHealth.ok) {
        transport = new LocalBridgeTransport();
      } else {
        if (!WebSerialTransport.isSupported()) {
          setState((prev) => ({
            ...prev,
            status: 'disconnected',
            channel: 'none',
            statusText: '当前浏览器不支持 Web Serial（请使用 Chrome / Edge）',
            errorText: '浏览器不支持 Web Serial',
          }));
          return null;
        }
        transport = new WebSerialTransport();
      }

      const meta = await transport.connect();
      const client = new PeekBitClient(transport);
      let handshake: HandshakeResult | null = null;
      let statusText = `已连接 · ${meta.label}`;

      try {
        handshake = await client.handshake();
        statusText = handshake.isBootloader
          ? `已连接 Bootloader 恢复态 · ${handshake.firmwareVersionText}`
          : `已连接 · ${meta.label} · ${handshake.firmwareVersionText}`;
      } catch {
        // 串口已打开但设备未响应 UFW1 握手时，保持连接并提示
        statusText = `已打开串口 · ${meta.label}（等待设备响应）`;
      }

      transportRef.current = transport;
      clientRef.current = client;

      setState((prev) => ({
        ...prev,
        status: 'connected',
        channel: transport.channel,
        statusText,
        handshake,
        errorText: null,
      }));
      return handshake;
    } catch (err) {
      const msg = err instanceof Error ? err.message : '连接串口失败';
      setState((prev) => ({
        ...prev,
        status: 'disconnected',
        channel: 'none',
        statusText: msg,
        handshake: null,
        errorText: msg,
      }));
      return null;
    }
  }, []);

  const confirmBootloaderPort = useCallback(async () => {
    const transport = transportRef.current;
    if (!transport) return;
    try {
      await transport.connect();
      setState((prev) => ({ ...prev, waitingBootPort: false }));
      bootPortResolverRef.current?.();
    } catch (err) {
      const error = err instanceof Error ? err : new Error('选择 Bootloader 串口失败');
      bootPortRejecterRef.current?.(error);
    } finally {
      bootPortResolverRef.current = null;
      bootPortRejecterRef.current = null;
    }
  }, []);

  const flashLocalUfs2 = useCallback(
    async (file: File, expectedBoard?: BoardManifest): Promise<string[]> => {
      if (!clientRef.current || !transportRef.current?.isConnected) {
        throw new Error('请先连接设备串口后再刷入 .ufs2 固件');
      }
      const bytes = new Uint8Array(await file.arrayBuffer());
      setState((prev) => ({
        ...prev,
        flashProgress: { stage: 'preparing', percent: 1, message: '准备读取固件文件…' },
        errorText: null,
      }));

      try {
        const result = await clientRef.current.flashUfs2(bytes, {
          expectedBoard,
          onProgress: (p) => {
            setState((prev) => ({
              ...prev,
              flashProgress: p,
              waitingBootPort: p.stage === 'waiting-boot-port',
            }));
          },
          onWaitBootloaderPort: () =>
            new Promise<void>((resolve, reject) => {
              bootPortResolverRef.current = resolve;
              bootPortRejecterRef.current = reject;
            }),
        });
        return result.warnings;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '固件烧录失败';
        setState((prev) => ({
          ...prev,
          flashProgress: null,
          waitingBootPort: false,
          errorText: msg,
        }));
        throw err;
      }
    },
    [],
  );

  const syncAppearance = useCallback(async (payload: SyncAppearancePayload) => {
    if (!clientRef.current || !transportRef.current?.isConnected) {
      throw new Error('当前未连接设备，请先在左侧选择设备并连接串口');
    }
    await clientRef.current.syncAppearance(payload);
  }, []);

  const previewBrightness = useCallback(async (percent: number) => {
    if (!clientRef.current || !transportRef.current?.isConnected) return;
    await clientRef.current.previewBrightness(percent).catch(() => {});
  }, []);

  const syncTime = useCallback(async () => {
    if (!clientRef.current || !transportRef.current?.isConnected) {
      throw new Error('当前未连接设备');
    }
    await clientRef.current.syncTime(new Date());
  }, []);

  const readDeviceConfig = useCallback(async (): Promise<DeviceReadbackConfig | null> => {
    if (!clientRef.current || !transportRef.current?.isConnected) return null;
    return clientRef.current.readDeviceConfig();
  }, []);

  const previewAgentStatus = useCallback(async (opts?: AgentPreviewOptions) => {
    if (!clientRef.current || !transportRef.current?.isConnected) {
      throw new Error('当前未连接设备，无法推送 Agent 预览');
    }
    await clientRef.current.previewAgentStatus(opts);
  }, []);

  const clearAgentStatus = useCallback(async () => {
    if (!clientRef.current || !transportRef.current?.isConnected) return;
    await clientRef.current.clearAgentStatus();
  }, []);

  const factoryReset = useCallback(async () => {
    if (!clientRef.current || !transportRef.current?.isConnected) {
      throw new Error('当前未连接设备');
    }
    await clientRef.current.factoryReset();
  }, []);

  return {
    state,
    connect,
    disconnect,
    confirmBootloaderPort,
    flashLocalUfs2,
    syncAppearance,
    previewBrightness,
    syncTime,
    readDeviceConfig,
    previewAgentStatus,
    clearAgentStatus,
    factoryReset,
  };
}
