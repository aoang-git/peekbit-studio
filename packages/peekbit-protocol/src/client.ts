import { BoardRegistry } from './boards/registry';
import type { BoardManifest } from './boards/types';
import {
  buildHelloPayload,
  buildSetBrightnessPayload,
  buildSetBrightnessPreviewPayload,
  buildSetClockAnimPayload,
  buildSetClockColorProfilePayload,
  buildSetClockStylePayload,
  buildSetDeviceSettingsPayload,
  buildSetFaceExtPayload,
  buildSetHomePayload,
  buildSetTagColorProfilePayload,
  buildSetTimePayload,
  buildStatusClearPayload,
  buildStatusSetV2Payload,
  buildWritePayload,
  formatVersionU32,
  hexToRgb565,
  parseGetBrightnessResponse,
  parseGetCapsResponse,
  parseGetClockColorProfileResponse,
  parseGetClockStyleResponse,
  parseGetDeviceSettingsResponse,
  parseGetFaceExtResponse,
  parseGetTagColorProfileResponse,
  parseHelloResponse,
  parseUfs2InfoResponse,
  type BrightnessConfig,
  type ClockColorMode,
  type ClockColorProfileData,
  type ClockStyleConfig,
  type DeviceCaps,
  type DeviceSettingsData,
  type FaceExtConfig,
  type HelloInfo,
  type TagColorProfileData,
  type Ufs2DeviceInfo,
} from './commands';
import { FirmwareRegistry, UFW1_FEATURES } from './firmwares/registry';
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
  detectedFirmwareId: string | undefined;
  firmwareVersionText: string;
}

export interface FlashProgress {
  stage:
    | 'preparing'
    | 'entering-boot'
    | 'waiting-boot-port'
    | 'erasing'
    | 'writing'
    | 'committing'
    | 'done';
  percent: number;
  message: string;
  bytesWritten?: number;
  totalBytes?: number;
}

/**
 * 一次完整回读的实机全部持久化配置（0x37 + 0x3B + 0x50 + 0x52 + 0x54 + 0x58）
 */
export interface DeviceReadbackConfig {
  deviceSettings: DeviceSettingsData | null;
  clockColorProfile: ClockColorProfileData | null;
  clockStyle: ClockStyleConfig | null;
  tagColorProfile: TagColorProfileData | null;
  brightness: BrightnessConfig | null;
  faceExt: FaceExtConfig | null;
}

export interface SyncAppearancePayload {
  // 0x32 SET_HOME
  skin: number;
  homeTags: number[];
  // 0x38 SET_DEVICE_SETTINGS
  minuteFaceEnabled: boolean;
  minuteTriggerSecond: number;
  defaultColorHex: string;
  animation: number;
  savedOrientation: number;
  durationSeconds: number;
  // 0x3C SET_CLOCK_COLOR_PROFILE
  clockColors: Array<{ mode: ClockColorMode; topHex: string; bottomHex: string }>;
  // 0x51 SET_CLOCK_STYLE
  cardEnabled: boolean;
  cardBgHex: string;
  // 0x53 SET_TAG_COLOR_PROFILE
  tagColors: Array<{ mode: 0 | 1; bgHex: string; fgHex: string }>;
  // 0x55 SET_BRIGHTNESS
  defaultBrightness: number;
  nightBrightness: number;
  nightStartHour: number;
  nightEndHour: number;
  // 0x59 SET_FACE_EXT
  faceFgHex: string;
  faceEyeHex: string;
  faceBadgeHex: string;
  badgeVisible: boolean;
  badgePos: number;
  startupBeep: boolean;
}

export interface AgentPreviewOptions {
  sourceLabel?: string;
  dotHex?: string;
  chipBgHex?: string;
  chipFgHex?: string;
  barHex?: string;
  textTopHex?: string;
  textBottomHex?: string;
  leaseMs?: number;
}

/**
 * 高层 PeekBit 设备会话客户端：封装握手、全量配置回读与写入、Agent TLV 推帧与 .ufs2 烧录/救砖
 */
export class PeekBitClient {
  private lastAgentEpoch = 1;
  private lastAgentSeq = 1;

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
        // 忽略早期固件不支持 GET_CAPS 的情况
      }
    } else {
      try {
        const ufs2Data = await this.sendChecked(UFW1_CMD.UFS2_INFO, undefined, 2500);
        ufs2Info = parseUfs2InfoResponse(ufs2Data);
      } catch {
        // 忽略可选查询失败
      }
    }

    const binding = detectedBoard
      ? FirmwareRegistry.resolveForBoard(detectedBoard.boardId)
      : undefined;

    return {
      hello,
      isBootloader,
      caps,
      ufs2Info,
      detectedBoard,
      detectedFirmwareId: binding?.firmwareId,
      firmwareVersionText: isBootloader
        ? `Bootloader ${formatVersionU32(hello.bootVer)}`
        : formatVersionU32(hello.fwVer),
    };
  }

  async syncTime(date: Date = new Date()): Promise<void> {
    await this.sendChecked(UFW1_CMD.SET_TIME, buildSetTimePayload(date), 2000);
  }

  async previewBrightness(percent: number, enabled = true): Promise<void> {
    await this.sendChecked(
      UFW1_CMD.SET_BRIGHTNESS_PREVIEW,
      buildSetBrightnessPreviewPayload(percent, enabled),
      1500,
    );
  }

  /**
   * 一次回读全部真实持久化配置（0x37 + 0x3B + 0x50 + 0x52 + 0x54 + 0x58），按能力位与单命令容错。
   */
  async readDeviceConfig(features = UFW1_FEATURES.ALL_V2): Promise<DeviceReadbackConfig> {
    const safeRead = async <T>(
      enabled: boolean,
      cmd: number,
      parser: (d: Uint8Array) => T,
    ): Promise<T | null> => {
      if (!enabled) return null;
      try {
        const data = await this.sendChecked(cmd, undefined, 2000);
        return parser(data);
      } catch {
        return null;
      }
    };

    const deviceSettings = await safeRead(
      (features & UFW1_FEATURES.THEME_SETTINGS) !== 0,
      UFW1_CMD.GET_DEVICE_SETTINGS,
      parseGetDeviceSettingsResponse,
    );
    const clockColorProfile = await safeRead(
      (features & UFW1_FEATURES.THEME_SETTINGS) !== 0,
      UFW1_CMD.GET_CLOCK_COLOR_PROFILE,
      parseGetClockColorProfileResponse,
    );
    const clockStyle = await safeRead(
      (features & UFW1_FEATURES.CLOCK_CARD) !== 0,
      UFW1_CMD.GET_CLOCK_STYLE,
      parseGetClockStyleResponse,
    );
    const tagColorProfile = await safeRead(
      (features & UFW1_FEATURES.TAG_COLOR_PROFILE) !== 0,
      UFW1_CMD.GET_TAG_COLOR_PROFILE,
      parseGetTagColorProfileResponse,
    );
    const brightness = await safeRead(
      (features & UFW1_FEATURES.PWM_BRIGHTNESS) !== 0,
      UFW1_CMD.GET_BRIGHTNESS,
      parseGetBrightnessResponse,
    );
    const faceExt = await safeRead(
      (features & UFW1_FEATURES.FACE_EXT_DOMAIN1) !== 0,
      UFW1_CMD.GET_FACE_EXT,
      parseGetFaceExtResponse,
    );

    return {
      deviceSettings,
      clockColorProfile,
      clockStyle,
      tagColorProfile,
      brightness,
      faceExt,
    };
  }

  /**
   * 一键全量写入全部语义配置（按能力位门控）并校时
   */
  async syncAppearance(
    config: SyncAppearancePayload,
    features = UFW1_FEATURES.ALL_V2,
  ): Promise<void> {
    await this.sendChecked(
      UFW1_CMD.SET_HOME,
      buildSetHomePayload(config.skin, config.homeTags),
      2000,
    ).catch(() => {});

    await this.sendChecked(
      UFW1_CMD.SET_CLOCK_ANIM,
      buildSetClockAnimPayload(config.animation),
      2000,
    ).catch(() => {});

    if ((features & UFW1_FEATURES.THEME_SETTINGS) !== 0) {
      await this.sendChecked(
        UFW1_CMD.SET_DEVICE_SETTINGS,
        buildSetDeviceSettingsPayload({
          minuteFaceEnabled: config.minuteFaceEnabled,
          minuteTriggerSecond: config.minuteTriggerSecond,
          colorRgb565: hexToRgb565(config.defaultColorHex),
          skin: config.skin,
          animation: config.animation,
          savedOrientation: config.savedOrientation,
          durationSeconds: config.durationSeconds,
          fontCrc: 0,
        }),
        3000,
      );

      await this.sendChecked(
        UFW1_CMD.SET_CLOCK_COLOR_PROFILE,
        buildSetClockColorProfilePayload(
          hexToRgb565(config.defaultColorHex),
          config.clockColors.map((e) => ({
            mode: e.mode,
            topRgb565: hexToRgb565(e.topHex),
            bottomRgb565: hexToRgb565(e.bottomHex),
          })),
        ),
        3000,
      );
    }

    if ((features & UFW1_FEATURES.CLOCK_CARD) !== 0) {
      await this.sendChecked(
        UFW1_CMD.SET_CLOCK_STYLE,
        buildSetClockStylePayload(config.cardEnabled, hexToRgb565(config.cardBgHex)),
        2500,
      );
    }

    if ((features & UFW1_FEATURES.TAG_COLOR_PROFILE) !== 0) {
      await this.sendChecked(
        UFW1_CMD.SET_TAG_COLOR_PROFILE,
        buildSetTagColorProfilePayload(
          config.tagColors.map((e) => ({
            mode: e.mode,
            bgRgb565: hexToRgb565(e.bgHex),
            fgRgb565: hexToRgb565(e.fgHex),
          })),
        ),
        3000,
      );
    }

    if ((features & UFW1_FEATURES.PWM_BRIGHTNESS) !== 0) {
      await this.sendChecked(
        UFW1_CMD.SET_BRIGHTNESS,
        buildSetBrightnessPayload({
          defaultBrightness: config.defaultBrightness,
          nightBrightness: config.nightBrightness,
          nightStartHour: config.nightStartHour,
          nightEndHour: config.nightEndHour,
        }),
        2500,
      );
    }

    if ((features & UFW1_FEATURES.FACE_EXT_DOMAIN1) !== 0) {
      await this.sendChecked(
        UFW1_CMD.SET_FACE_EXT,
        buildSetFaceExtPayload({
          faceFgRgb565: hexToRgb565(config.faceFgHex),
          faceEyeRgb565: hexToRgb565(config.faceEyeHex),
          faceBadgeRgb565: hexToRgb565(config.faceBadgeHex),
          badgeVisible: config.badgeVisible,
          badgePos: config.badgePos,
          startupBeep: config.startupBeep,
        }),
        2500,
      );
    }

    await this.syncTime();
  }

  async previewAgentStatus(opts: AgentPreviewOptions = {}): Promise<void> {
    this.lastAgentEpoch = (this.lastAgentEpoch + 1) & 0xffff || 1;
    this.lastAgentSeq = 1;
    const payload = buildStatusSetV2Payload({
      statusCode: 1, // WORKING
      epoch: this.lastAgentEpoch,
      stateSeq: this.lastAgentSeq,
      elapsedSec: 15,
      leaseMs: opts.leaseMs ?? 15000,
      mode: 1,
      confidence: 100,
      flags: 0,
      actionIds: [0x00000000],
      sourceLabel: opts.sourceLabel ?? 'PeekBit Studio',
      sourceDotRgb565: hexToRgb565(opts.dotHex ?? '#58b4ff'),
      chipStyle: {
        bgRgb565: hexToRgb565(opts.chipBgHex ?? '#1e2833'),
        fgRgb565: hexToRgb565(opts.chipFgHex ?? '#d5e4f2'),
      },
      statusBar: {
        barRgb565: hexToRgb565(opts.barHex ?? '#58b4ff'),
        effect: 0,
        param: 0,
      },
      statusText: {
        topRgb565: hexToRgb565(opts.textTopHex ?? '#ffffff'),
        bottomRgb565: hexToRgb565(opts.textBottomHex ?? '#86d2ff'),
      },
    });
    await this.sendChecked(UFW1_CMD.STATUS_SET, payload, 2500);
  }

  async clearAgentStatus(): Promise<void> {
    await this.sendChecked(
      UFW1_CMD.STATUS_CLEAR,
      buildStatusClearPayload(this.lastAgentEpoch, this.lastAgentSeq, 0),
      2000,
    );
  }

  async factoryReset(): Promise<void> {
    await this.sendChecked(UFW1_CMD.FACTORY_RESET, undefined, 4000);
  }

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
