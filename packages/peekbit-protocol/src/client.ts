import { BoardRegistry } from './boards/registry';
import type { BoardManifest } from './boards/types';
import {
  buildHelloPayload,
  buildSetBrightnessPayload,
  buildSetBrightnessPreviewPayload,
  buildSetClockAnimPayload,
  buildSetClockStylePayload,
  buildSetTimePayload,
  buildWritePayload,
  formatVersionU32,
  hexToRgb565,
  parseGetCapsResponse,
  parseHelloResponse,
  parseUfs2InfoResponse,
  type DeviceCaps,
  type HelloInfo,
  type Ufs2DeviceInfo,
} from './commands';
import type { IPeekBitTransport } from './transport/types';
import {
  parseUfs2Package,
  sliceUfs2WriteChunks,
  validateUfs2ForBoard,
  type Ufs2Package,
} from './ufs2';
import { formatStatusError, UFW1_CMD, UFW1_STATUS } from './ufw1';

export interface HandshakeResult {
  hello: HelloInfo;
  isBootloader: boolean;
  caps: DeviceCaps | null;
  ufs2Info: Ufs2DeviceInfo | null;
  detectedBoard: BoardManifest | undefined;
  firmwareVersionText: string;
}

export interface FlashProgress {
  stage: 'preparing' | 'entering-boot' | 'waiting-boot-port' | 'erasing' | 'writing' | 'committing' | 'done';
  percent: number;
  message: string;
  bytesWritten?: number;
  totalBytes?: number;
}

export interface SyncAppearancePayload {
  cardEnabled: boolean;
  cardBgHex: string;
  animId: number;
  animDurationMs: number;
  dayBrightness: number;
  nightEnabled: boolean;
  nightBrightness: number;
  nightStartMinutes: number;
  nightEndMinutes: number;
}

/**
 * 高层 PeekBit 设备会话客户端：封装握手、校时、外观同步与 .ufs2 烧录/救砖流程
 */
export class PeekBitClient {
  constructor(private readonly transport: IPeekBitTransport) {}

  private async sendChecked(
    cmd: number,
    payload?: Uint8Array,
    timeoutMs = 2500,
  ): Promise<Uint8Array> {
    const resp = await this.transport.request(cmd, payload, timeoutMs);
    if (resp.status !== UFW1_STATUS.OK) {
      throw new Error(formatStatusError(resp.status, resp.data));
    }
    return resp.data;
  }

  /**
   * 标准握手：HELLO -> (应用态: GET_CAPS / Bootloader态: UFS2_INFO)
   */
  async handshake(): Promise<HandshakeResult> {
    const nonce = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
    const helloData = await this.sendChecked(
      UFW1_CMD.HELLO,
      buildHelloPayload(nonce),
      2500,
    );
    const hello = parseHelloResponse(helloData);
    const isBootloader =
      hello.role === 0 || this.transport.meta?.usbProductId === 0xff11;

    let caps: DeviceCaps | null = null;
    let ufs2Info: Ufs2DeviceInfo | null = null;
    let detectedBoard = BoardRegistry.inferByAppCapacity(hello.appCapacity);

    if (!isBootloader) {
      try {
        const capsData = await this.sendChecked(UFW1_CMD.GET_CAPS, undefined, 2500);
        caps = parseGetCapsResponse(capsData);
        const bySize = BoardRegistry.inferByPanelSize(caps.width, caps.height);
        if (bySize) detectedBoard = bySize;
      } catch {
        // 部分早期或特殊固件可能不支持 GET_CAPS，保留 HELLO 推断结果
      }
    } else {
      try {
        const ufs2Data = await this.sendChecked(UFW1_CMD.UFS2_INFO, undefined, 2500);
        ufs2Info = parseUfs2InfoResponse(ufs2Data);
      } catch {
        // 忽略可选查询失败
      }
    }

    return {
      hello,
      isBootloader,
      caps,
      ufs2Info,
      detectedBoard,
      firmwareVersionText: isBootloader
        ? `Bootloader ${formatVersionU32(hello.bootVer)}`
        : formatVersionU32(hello.fwVer),
    };
  }

  async syncTime(date: Date = new Date()): Promise<void> {
    await this.sendChecked(UFW1_CMD.SET_TIME, buildSetTimePayload(date), 2000);
  }

  async previewBrightness(percent: number): Promise<void> {
    await this.sendChecked(
      UFW1_CMD.SET_BRIGHTNESS_PREVIEW,
      buildSetBrightnessPreviewPayload(percent),
      1500,
    );
  }

  async syncAppearance(config: SyncAppearancePayload): Promise<void> {
    await this.sendChecked(
      UFW1_CMD.SET_CLOCK_STYLE,
      buildSetClockStylePayload(config.cardEnabled, hexToRgb565(config.cardBgHex)),
      2000,
    );
    await this.sendChecked(
      UFW1_CMD.SET_CLOCK_ANIM,
      buildSetClockAnimPayload(config.animId, config.animDurationMs),
      2000,
    );
    await this.sendChecked(
      UFW1_CMD.SET_BRIGHTNESS,
      buildSetBrightnessPayload({
        dayPercent: config.dayBrightness,
        nightEnabled: config.nightEnabled,
        nightPercent: config.nightBrightness,
        nightStartMinutes: config.nightStartMinutes,
        nightEndMinutes: config.nightEndMinutes,
      }),
      2000,
    );
    await this.syncTime();
  }

  async factoryReset(): Promise<void> {
    await this.sendChecked(UFW1_CMD.FACTORY_RESET, undefined, 4000);
  }

  /**
   * 执行 .ufs2 固件烧录或纯 Bootloader 救砖流程。
   * - 若当前在应用态，先发 ENTER_BOOT 并通过 onWaitBootloaderPort 回调引导 Web Serial 用户二次选口。
   */
  async flashUfs2(
    rawBytes: Uint8Array,
    options: {
      expectedBoard?: BoardManifest;
      onProgress?: (p: FlashProgress) => void;
      onWaitBootloaderPort?: () => Promise<void>;
    } = {},
  ): Promise<{ pkg: Ufs2Package; warnings: string[] }> {
    const emit = (p: FlashProgress) => options.onProgress?.(p);

    emit({ stage: 'preparing', percent: 2, message: '正在解析并校验 .ufs2 签名固件包…' });
    const pkg = parseUfs2Package(rawBytes);

    let session = await this.handshake();
    const validation = validateUfs2ForBoard(
      pkg,
      session.detectedBoard ?? options.expectedBoard,
      {
        isRescueMode: session.isBootloader,
        deviceSeries: session.ufs2Info?.series,
        deviceKeyId: session.ufs2Info?.keyId,
      },
    );
    if (!validation.valid) {
      throw new Error(validation.errors.join('；'));
    }

    if (!session.isBootloader) {
      emit({
        stage: 'entering-boot',
        percent: 8,
        message: '正在请求设备重启进入 Bootloader…',
      });
      await this.sendChecked(UFW1_CMD.ENTER_BOOT, undefined, 2500);

      if (this.transport.channel === 'webserial') {
        await this.transport.disconnect();
        emit({
          stage: 'waiting-boot-port',
          percent: 12,
          message: '设备已重启为 Bootloader，请点击选择新的 USB Update 串口',
        });
        if (!options.onWaitBootloaderPort) {
          throw new Error('Web Serial 模式需要二次选择 Bootloader 串口');
        }
        await options.onWaitBootloaderPort();
      }
      session = await this.handshake();
      if (!session.isBootloader) {
        throw new Error('设备未能进入 Bootloader 模式，请重试');
      }
    }

    emit({ stage: 'erasing', percent: 18, message: '正在接管 Bootloader 并擦除目标分区…' });
    await this.sendChecked(UFW1_CMD.TAKEOVER, undefined, 3000);
    await this.sendChecked(UFW1_CMD.BEGIN, pkg.manifestBytes, 8000);

    const chunks = sliceUfs2WriteChunks(pkg.bodyBytes);
    let written = 0;
    const total = pkg.bodyBytes.length;

    for (const chunk of chunks) {
      await this.sendChecked(
        UFW1_CMD.WRITE,
        buildWritePayload(chunk.offset, chunk.data),
        4000,
      );
      written += chunk.data.length;
      const pct = 20 + Math.round((written / total) * 72);
      emit({
        stage: 'writing',
        percent: pct,
        message: `正在写入加密固件 (${(written / 1024).toFixed(1)} / ${(total / 1024).toFixed(1)} KB)…`,
        bytesWritten: written,
        totalBytes: total,
      });
    }

    emit({ stage: 'committing', percent: 95, message: '正在校验签名并提交启动…' });
    await this.sendChecked(UFW1_CMD.COMMIT, undefined, 8000);

    emit({ stage: 'done', percent: 100, message: '固件烧录完成，设备正在重启进入新固件！' });
    return { pkg, warnings: validation.warnings };
  }
}
