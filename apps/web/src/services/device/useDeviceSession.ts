import { useCallback, useEffect, useRef, useState } from 'react';
import {
  PeekBitClient,
  UFW1_FEATURES,
  WebSerialTransport,
  WebUsbCdcTransport,
  type AgentPreviewOptions,
  type BoardManifest,
  type BuzzerStepInput,
  type DeviceFontCharsetInfo,
  type DeviceReadbackConfig,
  type FaceCatalogItem,
  type FlashProgress,
  type FontResourceInfo,
  type HandshakeResult,
  type IPeekBitTransport,
  type MediaResourceInfo,
  type SyncAppearancePayload,
  type TransportChannel,
} from '@peekbit/protocol';

type DirectBrowserTransport = WebSerialTransport | WebUsbCdcTransport;

function createDirectBrowserTransport(): DirectBrowserTransport | null {
  if (WebSerialTransport.isSupported()) {
    return new WebSerialTransport();
  }
  if (WebUsbCdcTransport.isSupported()) {
    return new WebUsbCdcTransport();
  }
  return null;
}

function isDirectBrowserTransport(
  transport: IPeekBitTransport | null,
): transport is DirectBrowserTransport {
  return (
    transport instanceof WebSerialTransport ||
    transport instanceof WebUsbCdcTransport
  );
}

export interface DeviceSessionState {
  status: 'disconnected' | 'connecting' | 'connected' | 'error';
  channel: TransportChannel;
  statusText: string;
  handshake: HandshakeResult | null;
  fontCharset: DeviceFontCharsetInfo | null;
  flashProgress: FlashProgress | null;
  waitingBootPort: boolean;
  errorText: string | null;
}

function parseHexId(hex: string | undefined, fallback: number): number {
  if (!hex) return fallback;
  const parsed = Number.parseInt(hex.replace(/^0x/i, ''), 16);
  return Number.isFinite(parsed) ? parsed : fallback;
}

const DAEMON_BRIDGE_BASE = 'http://127.0.0.1:17307';
const DAEMON_YIELD_TTL_MS = 15_000;
const DAEMON_YIELD_RENEW_MS = 5_000;
const STUDIO_CLIENT_ID = `studio-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

async function requestDaemonSerialYield(ttlMs = DAEMON_YIELD_TTL_MS): Promise<{
  ok: boolean;
  releasedPort: string | null;
}> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 500);
  try {
    const res = await fetch(`${DAEMON_BRIDGE_BASE}/v1/serial/yield`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId: STUDIO_CLIENT_ID, ttlMs }),
      signal: controller.signal,
    });
    if (!res.ok) return { ok: false, releasedPort: null };
    const data = (await res.json()) as { ok?: boolean; releasedPort?: string | null };
    return { ok: Boolean(data.ok), releasedPort: data.releasedPort ?? null };
  } catch {
    return { ok: false, releasedPort: null };
  } finally {
    window.clearTimeout(timer);
  }
}

function releaseDaemonSerialYield(useBeacon = false): void {
  const payload = JSON.stringify({ clientId: STUDIO_CLIENT_ID });
  const url = `${DAEMON_BRIDGE_BASE}/v1/serial/release`;
  if (useBeacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    try {
      navigator.sendBeacon(url, new Blob([payload], { type: 'text/plain;charset=UTF-8' }));
      return;
    } catch {
      // fall through to fetch
    }
  }
  void fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
    keepalive: true,
  }).catch(() => {});
}

export function useDeviceSession() {
  const transportRef = useRef<IPeekBitTransport | null>(null);
  const clientRef = useRef<PeekBitClient | null>(null);
  const bootPortResolverRef = useRef<(() => void) | null>(null);
  const bootPortRejecterRef = useRef<((err: Error) => void) | null>(null);
  const transferBusyRef = useRef(false);
  const capsFeaturesRef = useRef<number>(UFW1_FEATURES.ALL_V2);

  const [state, setState] = useState<DeviceSessionState>({
    status: 'disconnected',
    channel: 'none',
    statusText: '未连接串口',
    handshake: null,
    fontCharset: null,
    flashProgress: null,
    waitingBootPort: false,
    errorText: null,
  });

  // 每 4 秒发送一次 0x25 PING 保活（固件 USB 应用会话 10 秒无通信会失效）；资源/固件传输期间自动暂停
  useEffect(() => {
    if (state.status !== 'connected' || state.handshake?.isBootloader) return;
    const timer = window.setInterval(() => {
      if (transferBusyRef.current) return;
      const client = clientRef.current;
      if (!client || !transportRef.current?.isConnected) return;
      void client.ping().catch(() => {});
    }, 4000);
    return () => window.clearInterval(timer);
  }, [state.status, state.handshake?.isBootloader]);

  const daemonYieldActiveRef = useRef(false);
  const daemonYieldTimerRef = useRef<number | null>(null);

  const stopDaemonYieldLease = useCallback((notifyRelease: boolean, useBeacon = false) => {
    if (daemonYieldTimerRef.current !== null) {
      window.clearInterval(daemonYieldTimerRef.current);
      daemonYieldTimerRef.current = null;
    }
    if (daemonYieldActiveRef.current) {
      daemonYieldActiveRef.current = false;
      if (notifyRelease) {
        releaseDaemonSerialYield(useBeacon);
      }
    }
  }, []);

  const startDaemonYieldRenew = useCallback(() => {
    daemonYieldActiveRef.current = true;
    if (daemonYieldTimerRef.current !== null) {
      window.clearInterval(daemonYieldTimerRef.current);
    }
    daemonYieldTimerRef.current = window.setInterval(() => {
      if (!daemonYieldActiveRef.current) return;
      void requestDaemonSerialYield(DAEMON_YIELD_TTL_MS);
    }, DAEMON_YIELD_RENEW_MS);
  }, []);

  useEffect(() => {
    const handlePageHide = () => {
      stopDaemonYieldLease(true, true);
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      stopDaemonYieldLease(true, true);
    };
  }, [stopDaemonYieldLease]);

  const disconnect = useCallback(async () => {
    if (transportRef.current) {
      await transportRef.current.disconnect().catch(() => {});
    }
    transportRef.current = null;
    clientRef.current = null;
    stopDaemonYieldLease(true, false);
    setState((prev) => ({
      ...prev,
      status: 'disconnected',
      channel: 'none',
      statusText: '未连接串口',
      handshake: null,
      fontCharset: null,
      waitingBootPort: false,
      errorText: null,
    }));
  }, [stopDaemonYieldLease]);

  const finalizeConnectedTransport = useCallback(
    async (
      transport: IPeekBitTransport,
      meta: { label: string },
    ): Promise<HandshakeResult | null> => {
      const client = new PeekBitClient(transport);
      let handshake: HandshakeResult | null = null;
      let fontCharset: DeviceFontCharsetInfo | null = null;
      let statusText = `已连接 · ${meta.label}`;

      try {
        handshake = await client.handshake();
        if (handshake.caps) {
          capsFeaturesRef.current = handshake.caps.features;
        }
        if (!handshake.isBootloader && handshake.caps) {
          fontCharset = await client.readFontCharset(handshake.caps.features);
        }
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
        fontCharset,
        errorText: null,
      }));
      return handshake;
    },
    [],
  );

  /**
   * 静默自动重连已授权串口/USB（不弹出浏览器选口框），用于重启回 App 或取消烧录后的恢复
   */
  const tryAutoReconnect = useCallback(
    async (
      filter?: { usbVendorId?: number; usbProductId?: number },
      waitMs = 0,
    ): Promise<HandshakeResult | null> => {
      const direct = createDirectBrowserTransport();
      if (!direct) return null;
      const meta =
        waitMs > 0 && filter
          ? await direct.waitForAuthorizedPort(filter, waitMs)
          : await direct.connectAuthorized(filter);
      if (!meta) return null;
      if (transportRef.current && transportRef.current !== direct) {
        await transportRef.current.disconnect().catch(() => {});
      }
      return finalizeConnectedTransport(direct, meta);
    },
    [finalizeConnectedTransport],
  );

  /**
   * 多通道连接：优先探测 peekbit-daemon 本地桥接，不在线则降级为 Web Serial（桌面）或 WebUSB CDC-ACM（Android Chrome）
   * @param preferAuthorized 为 true 时优先静默连接已授权设备，无已授权设备再弹出选择框
   */
  const connect = useCallback(
    async (preferAuthorized = false): Promise<HandshakeResult | null> => {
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

        // 策略 B：点击连接时先探测本地 peekbit-daemon 并请求让出串口，避免占用冲突
        const yieldRes = await requestDaemonSerialYield(DAEMON_YIELD_TTL_MS);
        if (yieldRes.ok) {
          startDaemonYieldRenew();
          if (yieldRes.releasedPort) {
            // 等待 Windows 串口驱动完全释放句柄
            await new Promise((r) => window.setTimeout(r, 180));
          }
        }

        const directTransport = createDirectBrowserTransport();
        if (!directTransport) {
          stopDaemonYieldLease(true, false);
          setState((prev) => ({
            ...prev,
            status: 'disconnected',
            channel: 'none',
            statusText:
              '当前浏览器不支持 Web Serial / WebUSB（请使用桌面 Chrome / Edge 或 Android Chrome）',
            errorText: '浏览器不支持 Web Serial / WebUSB',
          }));
          return null;
        }
        const transport: IPeekBitTransport = directTransport;
        let meta: { label: string } | null = null;
        if (preferAuthorized) {
          meta = await directTransport.connectAuthorized();
        }
        if (!meta) {
          meta = await directTransport.connect();
        }

        return await finalizeConnectedTransport(transport, meta);
      } catch (err) {
        stopDaemonYieldLease(true, false);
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
    },
    [finalizeConnectedTransport, startDaemonYieldRenew, stopDaemonYieldLease],
  );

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

  const cancelBootloaderPort = useCallback(() => {
    const rejecter = bootPortRejecterRef.current;
    bootPortResolverRef.current = null;
    bootPortRejecterRef.current = null;
    setState((prev) => ({
      ...prev,
      waitingBootPort: false,
      flashProgress: null,
    }));
    rejecter?.(new Error('已取消固件烧录'));
  }, []);

  const flashLocalUfs2 = useCallback(
    async (file: File, expectedBoard?: BoardManifest): Promise<string[]> => {
      if (!clientRef.current || !transportRef.current?.isConnected) {
        throw new Error('请先连接设备串口后再刷入 .ufs2 固件');
      }
      const vid = parseHexId(expectedBoard?.usb.vidHex, 0x36b7);
      const bootPid = parseHexId(expectedBoard?.usb.pidBootHex, 0xff11);
      const appPid = parseHexId(expectedBoard?.usb.pidAppHex, 0xff10);

      const bytes = new Uint8Array(await file.arrayBuffer());
      setState((prev) => ({
        ...prev,
        flashProgress: { stage: 'preparing', percent: 1, message: '准备读取固件文件…' },
        errorText: null,
      }));

      transferBusyRef.current = true;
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
          onAutoConnectBootloader: async () => {
            const transport = transportRef.current;
            if (!isDirectBrowserTransport(transport)) return false;
            const meta = await transport.waitForAuthorizedPort(
              { usbVendorId: vid, usbProductId: bootPid },
              3500,
            );
            return meta !== null;
          },
          onWaitBootloaderPort: () =>
            new Promise<void>((resolve, reject) => {
              bootPortResolverRef.current = resolve;
              bootPortRejecterRef.current = reject;
            }),
        });

        // 烧录完成后设备会重启回 App，自动释放旧 Bootloader 句柄并静默回连新固件
        if (
          transportRef.current?.channel === 'webserial' ||
          transportRef.current?.channel === 'webusb'
        ) {
          await transportRef.current.disconnect().catch(() => {});
          await new Promise((r) => setTimeout(r, 900));
          await tryAutoReconnect({ usbVendorId: vid, usbProductId: appPid }, 5000);
        }
        window.setTimeout(() => {
          setState((prev) =>
            prev.flashProgress?.stage === 'done'
              ? { ...prev, flashProgress: null }
              : prev,
          );
        }, 4000);
        return result.warnings;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '固件烧录失败';
        setState((prev) => ({
          ...prev,
          flashProgress: null,
          waitingBootPort: false,
          errorText: msg,
        }));
        // 若在等待 Bootloader 期间取消/失败，尝试自动恢复回连 App 串口，避免界面停留在断连态
        if (!transportRef.current?.isConnected) {
          void tryAutoReconnect({ usbVendorId: vid, usbProductId: appPid }, 2200);
        }
        throw err;
      } finally {
        transferBusyRef.current = false;
      }
    },
    [tryAutoReconnect],
  );

  const exitBootloaderToApp = useCallback(
    async (expectedBoard?: BoardManifest) => {
      if (!clientRef.current || !transportRef.current?.isConnected) return;
      const vid = parseHexId(expectedBoard?.usb.vidHex, 0x36b7);
      const appPid = parseHexId(expectedBoard?.usb.pidAppHex, 0xff10);
      try {
        await clientRef.current.runAppFromBootloader();
      } catch {
        // 部分设备收到 RUN_APP 后立即跳转断开串口
      }
      if (
        transportRef.current?.channel === 'webserial' ||
        transportRef.current?.channel === 'webusb'
      ) {
        await transportRef.current.disconnect().catch(() => {});
        await new Promise((r) => setTimeout(r, 900));
        await tryAutoReconnect({ usbVendorId: vid, usbProductId: appPid }, 4500);
      }
    },
    [tryAutoReconnect],
  );

  const syncAppearance = useCallback(async (payload: SyncAppearancePayload) => {
    if (!clientRef.current || !transportRef.current?.isConnected) {
      throw new Error('当前未连接设备，请先在左侧选择设备并连接串口');
    }
    await clientRef.current.syncAppearance(payload, capsFeaturesRef.current);
  }, []);

  const previewBrightness = useCallback(async (percent: number) => {
    if (!clientRef.current || !transportRef.current?.isConnected) return;
    await clientRef.current.previewBrightness(percent).catch(() => {});
  }, []);

  const syncTime = useCallback(async (date?: Date) => {
    if (!clientRef.current || !transportRef.current?.isConnected) {
      throw new Error('当前未连接设备');
    }
    await clientRef.current.syncTime(date ?? new Date());
  }, []);

  const readDeviceConfig = useCallback(async (): Promise<DeviceReadbackConfig | null> => {
    if (!clientRef.current || !transportRef.current?.isConnected) return null;
    return clientRef.current.readDeviceConfig(capsFeaturesRef.current);
  }, []);

  const getFaceCatalog = useCallback(async (): Promise<FaceCatalogItem[] | null> => {
    if (!clientRef.current || !transportRef.current?.isConnected) return null;
    try {
      return await clientRef.current.getFaceCatalog();
    } catch {
      return null;
    }
  }, []);

  const playBuzzer = useCallback(async (repeat: number, steps: BuzzerStepInput[]) => {
    if (!clientRef.current || !transportRef.current?.isConnected) {
      throw new Error('当前未连接设备，无法在实机蜂鸣器试播');
    }
    await clientRef.current.playBuzzer(repeat, steps);
  }, []);

  const stopBuzzer = useCallback(async () => {
    if (!clientRef.current || !transportRef.current?.isConnected) return;
    await clientRef.current.stopBuzzer().catch(() => {});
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

  const getFontResourceInfo = useCallback(async (): Promise<FontResourceInfo | null> => {
    if (!clientRef.current || !transportRef.current?.isConnected) return null;
    try {
      return await clientRef.current.getFontResourceInfo();
    } catch {
      return null;
    }
  }, []);

  const readFontSlot = useCallback(
    async (slot: 0 | 1, onProgress?: (pct: number) => void) => {
      if (!clientRef.current || !transportRef.current?.isConnected) {
        throw new Error('当前未连接设备');
      }
      transferBusyRef.current = true;
      try {
        return await clientRef.current.readFontSlot(slot, onProgress);
      } finally {
        transferBusyRef.current = false;
      }
    },
    [],
  );

  const writeFontSlot = useCallback(
    async (
      slot: 0 | 1,
      sfntBytes: Uint8Array,
      onProgress?: (pct: number, msg: string) => void,
    ) => {
      if (!clientRef.current || !transportRef.current?.isConnected) {
        throw new Error('当前未连接设备，请先连接串口后再写入字库');
      }
      transferBusyRef.current = true;
      try {
        return await clientRef.current.writeFontSlot(slot, sfntBytes, onProgress);
      } finally {
        transferBusyRef.current = false;
      }
    },
    [],
  );

  const clearFontSlot = useCallback(async (slot: 0 | 1) => {
    if (!clientRef.current || !transportRef.current?.isConnected) {
      throw new Error('当前未连接设备');
    }
    await clientRef.current.clearFontSlot(slot);
  }, []);

  const getMediaResourceInfo = useCallback(async (): Promise<MediaResourceInfo | null> => {
    if (!clientRef.current || !transportRef.current?.isConnected) return null;
    try {
      return await clientRef.current.getMediaResourceInfo();
    } catch {
      return null;
    }
  }, []);

  const readMediaPack = useCallback(
    async (onProgress?: (pct: number) => void) => {
      if (!clientRef.current || !transportRef.current?.isConnected) {
        throw new Error('当前未连接设备');
      }
      transferBusyRef.current = true;
      try {
        return await clientRef.current.readMediaPack(onProgress);
      } finally {
        transferBusyRef.current = false;
      }
    },
    [],
  );

  const writeMediaPack = useCallback(
    async (body: Uint8Array, onProgress?: (pct: number, msg: string) => void) => {
      if (!clientRef.current || !transportRef.current?.isConnected) {
        throw new Error('当前未连接设备，请先连接串口后再写入媒体包');
      }
      transferBusyRef.current = true;
      try {
        return await clientRef.current.writeMediaPack(body, onProgress);
      } finally {
        transferBusyRef.current = false;
      }
    },
    [],
  );

  const clearMediaPack = useCallback(async () => {
    if (!clientRef.current || !transportRef.current?.isConnected) {
      throw new Error('当前未连接设备');
    }
    await clientRef.current.clearMediaPack();
  }, []);

  const playFaceWireId = useCallback(async (wireId: number, leaseMs = 10000) => {
    if (!clientRef.current || !transportRef.current?.isConnected) {
      throw new Error('当前未连接设备');
    }
    await clientRef.current.playFaceWireId(wireId, leaseMs);
  }, []);

  const playMediaSlot = useCallback(async (slotIndex: number) => {
    if (!clientRef.current || !transportRef.current?.isConnected) {
      throw new Error('当前未连接设备');
    }
    await clientRef.current.playMediaSlot(slotIndex);
  }, []);

  return {
    state,
    connect,
    disconnect,
    confirmBootloaderPort,
    cancelBootloaderPort,
    exitBootloaderToApp,
    flashLocalUfs2,
    syncAppearance,
    previewBrightness,
    syncTime,
    readDeviceConfig,
    getFaceCatalog,
    playBuzzer,
    stopBuzzer,
    previewAgentStatus,
    clearAgentStatus,
    factoryReset,
    getFontResourceInfo,
    readFontSlot,
    writeFontSlot,
    clearFontSlot,
    getMediaResourceInfo,
    readMediaPack,
    writeMediaPack,
    clearMediaPack,
    playFaceWireId,
    playMediaSlot,
  };
}
