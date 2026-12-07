import { BoardRegistry } from './boards/registry';
import type { BoardManifest } from './boards/types';
import {
  FACE_WIRE_AUTO,
  buildBuzzerPlayPayload,
  buildGetFaceCatalogPayload,
  buildGetFontCharsetPayload,
  buildHelloPayload,
  buildSetBrightnessPayload,
  buildSetBrightnessPreviewPayload,
  buildSetClockAnimPayload,
  buildSetClockColorProfilePayload,
  buildSetClockStylePayload,
  buildSetDeviceSettingsPayload,
  buildSetFaceExtPayload,
  buildSetHomePayload,
  buildSetMinuteFacePlanPayload,
  buildSetPersistTagPayload,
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
  parseGetFaceCatalogResponse,
  parseGetFaceExtResponse,
  parseFontCharsetResponse,
  parseGetMinuteFacePlanResponse,
  parseGetPersistTagsResponse,
  parseGetTagColorProfileResponse,
  parseHelloResponse,
  parseUfs2InfoResponse,
  type BrightnessConfig,
  type BuzzerStepInput,
  type ClockColorMode,
  type ClockColorProfileData,
  type ClockStyleConfig,
  type DeviceCaps,
  type DeviceFontCharsetEntry,
  type DeviceFontCharsetInfo,
  type DeviceSettingsData,
  type FaceCatalogItem,
  type FaceExtConfig,
  type HelloInfo,
  type MinuteFacePlanData,
  type PersistTagsData,
  type TagColorProfileData,
  type Ufs2DeviceInfo,
} from './commands';
import { FirmwareRegistry, UFW1_FEATURES } from './firmwares/registry';
import {
  RESOURCE_MAX_CHUNK_BYTES,
  SFNT_TOTAL_BYTES,
  buildFontBeginPayload,
  buildFontClearPayload,
  buildFontInfoPayload,
  buildFontKindOnlyPayload,
  buildFontReadPayload,
  buildFontWritePayload,
  computeSfntCrc32c,
  parseFontInfoResponse,
  parseFontReadResponse,
  type FontResourceInfo,
} from './sfnt';
import {
  buildMediaBeginPayload,
  buildMediaInfoPayload,
  buildMediaKindOnlyPayload,
  buildMediaReadPayload,
  buildMediaWritePayload,
  parseMediaInfoResponse,
  parseMediaReadResponse,
  type MediaResourceInfo,
} from './sgpk';
import { crc32c } from './crc32c';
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
 * 一次完整回读的实机全部持久化配置（0x37 + 0x39 + 0x3B + 0x50 + 0x52 + 0x54 + 0x58 + 0x5C）
 */
export interface DeviceReadbackConfig {
  deviceSettings: DeviceSettingsData | null;
  minuteFacePlan: MinuteFacePlanData | null;
  clockColorProfile: ClockColorProfileData | null;
  clockStyle: ClockStyleConfig | null;
  tagColorProfile: TagColorProfileData | null;
  brightness: BrightnessConfig | null;
  faceExt: FaceExtConfig | null;
  persistTags: PersistTagsData | null;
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
  fontCrc?: number;
  // 0x3A SET_MINUTE_FACE_PLAN（空数组或仅含单个 AUTO 时写入 count=0 恢复出厂默认）
  minuteFacePlan?: number[];
  facePackCrc?: number;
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
  offlineDimSupported?: boolean;
  offlineDimEnabled?: boolean;
  offlineDimBrightness?: number;
  offlineDimDelaySec?: number;
  // 0x59 SET_FACE_EXT
  faceFgHex: string;
  faceEyeHex: string;
  faceBadgeHex: string;
  badgeVisible: boolean;
  badgePos: number;
  startupBeep: boolean;
  // 0x5D SET_PERSIST_TAGS（Domain 1 schema 2 离线持久化自定义标签）
  offlineLocalMask?: number;
  persistTags?: Array<{
    enabled: boolean;
    bgHex: string;
    fgHex: string;
    text: string;
  }>;
}

export interface AgentPreviewChipOptions {
  iconKind: 0 | 1 | 2;
  bgHex: string;
  fgHex: string;
  accentHex?: string;
  text: string;
}

export interface AgentPreviewOptions {
  stateId?: number;
  elapsedSec?: number;
  actionIds?: number[];
  sourceLabel?: string;
  dotHex?: string;
  chipBgHex?: string;
  chipFgHex?: string;
  barHex?: string;
  textTopHex?: string;
  textBottomHex?: string;
  customTitle?: string;
  customChips?: AgentPreviewChipOptions[];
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
    allowSessionRecover = true,
  ): Promise<Uint8Array> {
    const resp = await this.transport.request(cmd, payload, timeoutMs);
    if (
      resp.status === UFW1_STATUS.SESSION_INVALID &&
      allowSessionRecover &&
      cmd !== UFW1_CMD.HELLO
    ) {
      // USB 应用会话 10 s 无通信会自动失效；静默重发 HELLO 恢复会话并重试一次原命令
      const nonce = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
      const helloResp = await this.transport.request(
        UFW1_CMD.HELLO,
        buildHelloPayload(nonce),
        2500,
      );
      if (helloResp.status === UFW1_STATUS.OK) {
        const retry = await this.transport.request(cmd, payload, timeoutMs);
        if (retry.status === UFW1_STATUS.OK) {
          return retry.data;
        }
        throw new Error(formatStatusError(retry.status, retry.data));
      }
    }
    if (resp.status !== UFW1_STATUS.OK) {
      throw new Error(formatStatusError(resp.status, resp.data));
    }
    return resp.data;
  }

  async ping(): Promise<void> {
    await this.sendChecked(UFW1_CMD.PING, undefined, 1500);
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
  async readDeviceConfig(features: number = UFW1_FEATURES.ALL_V2): Promise<DeviceReadbackConfig> {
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
    const minuteFacePlan = await safeRead(
      (features & UFW1_FEATURES.THEME_SETTINGS) !== 0,
      UFW1_CMD.GET_MINUTE_FACE_PLAN,
      parseGetMinuteFacePlanResponse,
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
    const persistTags = await safeRead(
      (features & UFW1_FEATURES.PERSIST_TAGS) !== 0,
      UFW1_CMD.GET_PERSIST_TAGS,
      parseGetPersistTagsResponse,
    );

    return {
      deviceSettings,
      minuteFacePlan,
      clockColorProfile,
      clockStyle,
      tagColorProfile,
      brightness,
      faceExt,
      persistTags,
    };
  }

  /**
   * 0x41 GET_FACE_CATALOG：分页拉取设备全部可用表情与媒体目录（AUTO / 内置表情 / 已安装媒体槽）
   */
  async getFaceCatalog(): Promise<FaceCatalogItem[]> {
    const all: FaceCatalogItem[] = [];
    let cursor = 0;
    for (let pageIdx = 0; pageIdx < 32; pageIdx++) {
      const data = await this.sendChecked(
        UFW1_CMD.GET_FACE_CATALOG,
        buildGetFaceCatalogPayload(cursor),
        2500,
      );
      const page = parseGetFaceCatalogResponse(data);
      all.push(...page.entries);
      if (page.nextCursor === 0xff || page.nextCursor <= cursor) {
        break;
      }
      cursor = page.nextCursor;
    }
    return all;
  }

  /**
   * 0x39 GET_MINUTE_FACE_PLAN：读取持久化分钟表情播放列表
   */
  async getMinuteFacePlan(): Promise<MinuteFacePlanData> {
    const data = await this.sendChecked(UFW1_CMD.GET_MINUTE_FACE_PLAN, undefined, 2500);
    return parseGetMinuteFacePlanResponse(data);
  }

  /**
   * 0x3A SET_MINUTE_FACE_PLAN：写入并持久化分钟表情播放列表（空数组或仅含单个 AUTO 恢复出厂默认）
   */
  async setMinuteFacePlan(ids: number[], facePackCrc = 0): Promise<void> {
    const normalized =
      ids.length === 1 && (ids[0] >>> 0) === FACE_WIRE_AUTO ? [] : ids;
    await this.sendChecked(
      UFW1_CMD.SET_MINUTE_FACE_PLAN,
      buildSetMinuteFacePlanPayload(normalized, facePackCrc),
      3000,
    );
  }

  /**
   * 一键全量写入全部语义配置（按能力位门控）并校时
   */
  async syncAppearance(
    config: SyncAppearancePayload,
    features: number = UFW1_FEATURES.ALL_V2,
  ): Promise<void> {
    try {
      await this.sendChecked(
        UFW1_CMD.SET_HOME,
        buildSetHomePayload(config.skin, config.homeTags),
        2000,
      );
    } catch {
      if (config.skin >= 2) {
        await this.sendChecked(
          UFW1_CMD.SET_HOME,
          buildSetHomePayload(0, config.homeTags),
          2000,
        ).catch(() => {});
      }
    }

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
          fontCrc: config.skin >= 2 ? (config.fontCrc ?? 0) : 0,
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

      if (config.minuteFacePlan !== undefined) {
        await this.setMinuteFacePlan(config.minuteFacePlan, config.facePackCrc ?? 0);
      }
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
          ...(config.offlineDimSupported
            ? {
                offlineDimEnabled: config.offlineDimEnabled ?? false,
                offlineDimBrightness: config.offlineDimBrightness ?? 0,
                offlineDimDelaySec: config.offlineDimDelaySec ?? 30,
              }
            : {}),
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

    if (
      (features & UFW1_FEATURES.PERSIST_TAGS) !== 0 &&
      config.persistTags &&
      config.persistTags.length >= 2
    ) {
      const localMask =
        config.offlineLocalMask !== undefined
          ? config.offlineLocalMask & 0x07
          : ((config.homeTags.includes(1) ? 1 : 0) |
              (config.homeTags.includes(2) ? 2 : 0) |
              (config.homeTags.includes(3) ? 4 : 0));

      for (let i = 0; i < 2; i++) {
        const slot = config.persistTags[i];
        await this.sendChecked(
          UFW1_CMD.SET_PERSIST_TAGS,
          buildSetPersistTagPayload({
            slotIndex: i as 0 | 1,
            enabled: slot.enabled,
            bgRgb565: hexToRgb565(slot.bgHex),
            fgRgb565: hexToRgb565(slot.fgHex),
            offlineLocalMask: i === 0 ? localMask : 0xff,
            text: slot.text,
          }),
          3000,
        );
      }
    }

    await this.syncTime().catch(() => {});
  }

  /**
   * 0x57 BUZZER_PLAY：向实机无源蜂鸣器下发音序/扫频并立即播放
   */
  async playBuzzer(repeat: number, steps: BuzzerStepInput[]): Promise<void> {
    await this.sendChecked(
      UFW1_CMD.BUZZER_PLAY,
      buildBuzzerPlayPayload(repeat, steps),
      2500,
    );
  }

  /**
   * 0x57 BUZZER_PLAY (count=0)：立即静音停止蜂鸣器
   */
  async stopBuzzer(): Promise<void> {
    await this.sendChecked(
      UFW1_CMD.BUZZER_PLAY,
      buildBuzzerPlayPayload(1, []),
      1500,
    );
  }

  /**
   * 0x5E GET_FONT_CHARSET：分页回读设备内置字库（0=g_nv_label18, 1=g_nv_status32）支持的字符集
   */
  private async readSingleFontCharset(
    fontId: 0 | 1,
  ): Promise<DeviceFontCharsetEntry | null> {
    let startIndex = 0;
    let fontHeight = 0;
    let hasFullAscii = false;
    const extraChars: string[] = [];

    for (let pageNo = 0; pageNo < 16; pageNo++) {
      const data = await this.sendChecked(
        UFW1_CMD.GET_FONT_CHARSET,
        buildGetFontCharsetPayload(fontId, startIndex),
        1500,
      );
      const page = parseFontCharsetResponse(data);
      fontHeight = page.fontHeight;
      hasFullAscii = (page.flags & 0x01) !== 0;
      for (const cp of page.codepoints) {
        if (cp >= 0x80) {
          extraChars.push(String.fromCharCode(cp));
        }
      }
      if (page.nextIndex === 0xffff || page.codepoints.length === 0) {
        break;
      }
      startIndex = page.nextIndex;
    }

    return {
      fontId,
      fontHeight,
      hasFullAscii,
      extraChars,
    };
  }

  async readFontCharset(
    features: number = UFW1_FEATURES.ALL_V2,
  ): Promise<DeviceFontCharsetInfo> {
    if ((features & UFW1_FEATURES.UTF8_CHARSET_AND_AGENT_CUSTOM) === 0) {
      return {
        supported: false,
        labelFont: null,
        statusFont: null,
      };
    }

    try {
      const labelFont = await this.readSingleFontCharset(0);
      const statusFont = await this.readSingleFontCharset(1);
      return {
        supported: Boolean(labelFont || statusFont),
        labelFont,
        statusFont,
      };
    } catch {
      return {
        supported: false,
        labelFont: null,
        statusFont: null,
      };
    }
  }

  async previewAgentStatus(opts: AgentPreviewOptions = {}): Promise<void> {
    this.lastAgentEpoch = 1;
    this.lastAgentSeq = (this.lastAgentSeq + 1) & 0xffff || 1;
    const customChips =
      opts.customChips && opts.customChips.length > 0
        ? opts.customChips.slice(0, 3).map((chip) => ({
            iconKind: chip.iconKind,
            bgRgb565: hexToRgb565(chip.bgHex),
            fgRgb565: hexToRgb565(chip.fgHex),
            accentRgb565: hexToRgb565(chip.accentHex ?? chip.fgHex),
            text: chip.text,
          }))
        : undefined;

    const payload = buildStatusSetV2Payload({
      sourceEpoch: this.lastAgentEpoch,
      statusInstanceId: this.lastAgentSeq,
      agentInstanceId: 1,
      elapsedSec: opts.elapsedSec ?? 15,
      leaseMs: opts.leaseMs ?? 15000,
      stateId: opts.stateId ?? 1, // WORKING
      confidence: 100,
      faceRepeat: 0,
      actionIds:
        opts.actionIds && opts.actionIds.length > 0 ? opts.actionIds : [0x00000000],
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
      customTitle: opts.customTitle,
      customChips,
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

  /**
   * 查询设备 SFNT v2 双槽字库信息（0x70 kind=2）
   */
  async getFontResourceInfo(): Promise<FontResourceInfo> {
    const data = await this.sendChecked(
      UFW1_CMD.RESOURCE_INFO,
      buildFontInfoPayload(),
      2500,
    );
    return parseFontInfoResponse(data);
  }

  /**
   * 分块回读设备指定槽位（0 或 1）的完整 5,740 B SFNT v2 字库并校验 CRC32C
   */
  async readFontSlot(
    slot: 0 | 1,
    onProgress?: (percent: number) => void,
  ): Promise<{ bytes: Uint8Array; crc32c: number }> {
    const info = await this.getFontResourceInfo();
    const slotInfo = info.slots[slot];
    if (!slotInfo.available) {
      throw new Error(`设备自定义字库槽 ${slot + 1} 为空`);
    }

    const total = info.fontBytes || SFNT_TOTAL_BYTES;
    const chunkMax = Math.min(info.chunkMax || RESOURCE_MAX_CHUNK_BYTES, RESOURCE_MAX_CHUNK_BYTES);
    const out = new Uint8Array(total);
    let offset = 0;

    while (offset < total) {
      const count = Math.min(chunkMax, total - offset);
      const data = await this.sendChecked(
        UFW1_CMD.RESOURCE_READ,
        buildFontReadPayload(slot, offset, count),
        2500,
      );
      const chunk = parseFontReadResponse(data);
      if (chunk.offset !== offset) {
        throw new Error(`字库回读偏移不匹配：期望 ${offset}，实际 ${chunk.offset}`);
      }
      out.set(chunk.data, offset);
      offset += chunk.count;
      onProgress?.(Math.min(100, Math.round((offset / total) * 100)));
    }

    const actualCrc = computeSfntCrc32c(out);
    if (slotInfo.crc32c !== 0 && actualCrc !== slotInfo.crc32c) {
      throw new Error(
        `字库回读 CRC32C 校验失败：期望 0x${slotInfo.crc32c.toString(16)}，实际 0x${actualCrc.toString(16)}`,
      );
    }
    return { bytes: out, crc32c: actualCrc };
  }

  /**
   * 写入 5,740 B SFNT v2 字库到设备槽 0 或槽 1（BEGIN -> 248B WRITE + 重试 -> COMMIT + 回读校验）
   */
  async writeFontSlot(
    slot: 0 | 1,
    sfntBytes: Uint8Array,
    onProgress?: (percent: number, message: string) => void,
  ): Promise<{ crc32c: number; generation: number }> {
    const crc = computeSfntCrc32c(sfntBytes);
    onProgress?.(2, `正在准备写入自定义字体槽 ${slot + 1}（5.6 KB）…`);

    await this.sendChecked(
      UFW1_CMD.RESOURCE_BEGIN,
      buildFontBeginPayload(slot, crc),
      4000,
    );

    let offset = 0;
    try {
      while (offset < sfntBytes.length) {
        const size = Math.min(RESOURCE_MAX_CHUNK_BYTES, sfntBytes.length - offset);
        const chunk = sfntBytes.subarray(offset, offset + size);

        let lastErr: unknown;
        for (let attempt = 1; attempt <= 3; attempt++) {
          try {
            await this.sendChecked(
              UFW1_CMD.RESOURCE_WRITE,
              buildFontWritePayload(slot, offset, chunk),
              4000,
            );
            lastErr = null;
            break;
          } catch (err) {
            lastErr = err;
          }
        }
        if (lastErr) {
          throw new Error(
            `写入字库分片失败（offset=${offset}）：${lastErr instanceof Error ? lastErr.message : String(lastErr)}`,
          );
        }

        offset += size;
        const pct = 5 + Math.round((offset / sfntBytes.length) * 85);
        onProgress?.(pct, `正在写入字库点阵（${offset} / ${sfntBytes.length} B）…`);
      }

      onProgress?.(94, '正在校验 CRC32C 并提交字库到 Flash…');
      await this.sendChecked(
        UFW1_CMD.RESOURCE_COMMIT,
        buildFontKindOnlyPayload(),
        6000,
      );
    } catch (err) {
      await this.sendChecked(
        UFW1_CMD.RESOURCE_ABORT,
        buildFontKindOnlyPayload(),
        2000,
      ).catch(() => {});
      throw err;
    }

    // 0x73 COMMIT 后固件在主循环异步写页头与校验 CRC，轮询 0x77 RESOURCE_PENDING 直至空闲
    const deadline = Date.now() + 6000;
    let verified = await this.getFontResourceInfo();
    while (
      Date.now() < deadline &&
      (!verified.slots[slot].available || verified.slots[slot].crc32c !== crc)
    ) {
      let pending = false;
      try {
        const pData = await this.sendChecked(
          UFW1_CMD.RESOURCE_PENDING,
          buildFontKindOnlyPayload(),
          2000,
        );
        pending = pData.length > 0 && pData[0] !== 0;
      } catch {
        pending = false;
      }
      await new Promise((r) => setTimeout(r, pending ? 150 : 120));
      verified = await this.getFontResourceInfo();
      if (!pending && verified.slots[slot].available && verified.slots[slot].crc32c === crc) {
        break;
      }
    }

    const slotInfo = verified.slots[slot];
    if (!slotInfo.available || slotInfo.crc32c !== crc) {
      throw new Error('字库提交后校验未通过，请重试');
    }

    onProgress?.(100, `自定义字体槽 ${slot + 1} 写入并校验完成！`);
    return { crc32c: crc, generation: slotInfo.generation };
  }

  /**
   * 清空设备指定自定义字库槽（0x76 kind=2）
   */
  async clearFontSlot(slot: 0 | 1): Promise<void> {
    await this.sendChecked(
      UFW1_CMD.RESOURCE_CLEAR,
      buildFontClearPayload(slot),
      4000,
    );
  }

  /**
   * 查询设备 SGPK v3 媒体包信息（0x70 kind=1，32 B）
   */
  async getMediaResourceInfo(): Promise<MediaResourceInfo> {
    const data = await this.sendChecked(
      UFW1_CMD.RESOURCE_INFO,
      buildMediaInfoPayload(),
      2500,
    );
    return parseMediaInfoResponse(data);
  }

  /**
   * 分片回读设备 SGPK v3 完整媒体包正文并校验 CRC32C
   */
  async readMediaPack(
    onProgress?: (percent: number) => void,
  ): Promise<{ body: Uint8Array; crc32c: number; info: MediaResourceInfo }> {
    const info = await this.getMediaResourceInfo();
    if (!info.available || info.bodyLength === 0) {
      throw new Error('设备当前未安装自定义媒体包');
    }

    const total = info.bodyLength;
    const chunkMax = Math.min(info.chunkMax || RESOURCE_MAX_CHUNK_BYTES, RESOURCE_MAX_CHUNK_BYTES);
    const out = new Uint8Array(total);
    let offset = 0;

    while (offset < total) {
      const count = Math.min(chunkMax, total - offset);
      const data = await this.sendChecked(
        UFW1_CMD.RESOURCE_READ,
        buildMediaReadPayload(offset, count),
        2500,
      );
      const chunk = parseMediaReadResponse(data);
      if (chunk.offset !== offset) {
        throw new Error(`媒体包回读偏移不匹配：期望 ${offset}，实际 ${chunk.offset}`);
      }
      out.set(chunk.data, offset);
      offset += chunk.count;
      onProgress?.(Math.min(100, Math.round((offset / total) * 100)));
    }

    const actualCrc = crc32c(out);
    if (info.crc32c !== 0 && actualCrc !== info.crc32c) {
      throw new Error(
        `媒体包回读 CRC32C 校验失败：期望 0x${info.crc32c.toString(16)}，实际 0x${actualCrc.toString(16)}`,
      );
    }
    return { body: out, crc32c: actualCrc, info };
  }

  /**
   * 写入 SGPK v3 完整媒体包到设备 Flash（BEGIN -> 248 B WRITE 重试 -> COMMIT -> 轮询 0x77 PENDING -> 0x70 CRC 校验）
   */
  async writeMediaPack(
    body: Uint8Array,
    onProgress?: (percent: number, message: string) => void,
  ): Promise<{ crc32c: number; info: MediaResourceInfo }> {
    const crc = crc32c(body);
    onProgress?.(2, `正在准备写入媒体包（${(body.length / 1024).toFixed(1)} KB）…`);

    await this.sendChecked(
      UFW1_CMD.RESOURCE_BEGIN,
      buildMediaBeginPayload(body.length, crc),
      6000,
    );

    let offset = 0;
    try {
      while (offset < body.length) {
        const size = Math.min(RESOURCE_MAX_CHUNK_BYTES, body.length - offset);
        const chunk = body.subarray(offset, offset + size);

        let lastErr: unknown;
        for (let attempt = 1; attempt <= 3; attempt++) {
          try {
            await this.sendChecked(
              UFW1_CMD.RESOURCE_WRITE,
              buildMediaWritePayload(offset, chunk),
              4000,
            );
            lastErr = null;
            break;
          } catch (err) {
            lastErr = err;
          }
        }
        if (lastErr) {
          throw new Error(
            `写入媒体分片失败（offset=${offset}）：${lastErr instanceof Error ? lastErr.message : String(lastErr)}`,
          );
        }

        offset += size;
        const pct = 5 + Math.round((offset / body.length) * 85);
        onProgress?.(
          pct,
          `正在写入媒体包（${(offset / 1024).toFixed(1)} / ${(body.length / 1024).toFixed(1)} KB）…`,
        );
      }

      onProgress?.(92, '正在校验 CRC32C 与每帧 RLE 边界并提交 Flash…');
      await this.sendChecked(
        UFW1_CMD.RESOURCE_COMMIT,
        buildMediaKindOnlyPayload(),
        6000,
      );
    } catch (err) {
      await this.sendChecked(
        UFW1_CMD.RESOURCE_ABORT,
        buildMediaKindOnlyPayload(),
        2000,
      ).catch(() => {});
      throw err;
    }

    const deadline = Date.now() + 10000;
    let verified = await this.getMediaResourceInfo();
    while (
      Date.now() < deadline &&
      (!verified.available || verified.crc32c !== crc)
    ) {
      let pending = false;
      try {
        const pData = await this.sendChecked(
          UFW1_CMD.RESOURCE_PENDING,
          buildMediaKindOnlyPayload(),
          2000,
        );
        pending = pData.length > 0 && pData[0] !== 0;
      } catch {
        pending = false;
      }
      await new Promise((r) => setTimeout(r, pending ? 180 : 120));
      verified = await this.getMediaResourceInfo();
      if (!pending && verified.available && verified.crc32c === crc) break;
    }

    if (!verified.available || verified.crc32c !== crc) {
      throw new Error('媒体包提交后校验未通过，请重试');
    }

    onProgress?.(100, `媒体包（${verified.slotCount} 槽 / ${verified.totalFrames} 帧）写入并校验完成！`);
    return { crc32c: crc, info: verified };
  }

  /**
   * 清空设备 SGPK v3 媒体包（0x76 kind=1）
   */
  async clearMediaPack(): Promise<void> {
    await this.sendChecked(
      UFW1_CMD.RESOURCE_CLEAR,
      buildMediaKindOnlyPayload(),
      4000,
    );
  }

  /**
   * 实机主动播放指定 wire_id（内置表情 / AUTO / RANDOM / 自定义槽位）并持续指定租约（默认 10 秒）：
   * 优先使用 0x60 STATUS_SET (STANDBY=9, 无 TLV, leaseMs=10000) 精确控制租约，
   * 若固件拒绝则自动回退至 0x43 FACE_PLAY。
   */
  async playFaceWireId(wireId: number, leaseMs = 10000): Promise<void> {
    const u = wireId >>> 0;
    try {
      this.lastAgentEpoch = 1;
      this.lastAgentSeq = (this.lastAgentSeq + 1) & 0xffff || 1;
      const payload = buildStatusSetV2Payload({
        sourceEpoch: this.lastAgentEpoch,
        statusInstanceId: this.lastAgentSeq,
        agentInstanceId: 1,
        elapsedSec: 0,
        leaseMs,
        stateId: 9, // STANDBY（保持带表情时钟布局并按 leaseMs 定时退出，禁止 TLV）
        confidence: 100,
        faceRepeat: 1,
        actionIds: [u],
      });
      await this.sendChecked(UFW1_CMD.STATUS_SET, payload, 2500);
      return;
    } catch {
      // 回退到 0x43 FACE_PLAY
    }
    const buf = new Uint8Array(4);
    new DataView(buf.buffer).setUint32(0, u, true);
    await this.sendChecked(UFW1_CMD.FACE_PLAY, buf, 2000);
  }

  /**
   * 实机主动播放指定自定义媒体槽位并持续指定租约（默认 10 秒）
   */
  async playMediaSlot(slotIndex: number, leaseMs = 10000): Promise<void> {
    const wireId = (0x03000001 + slotIndex) >>> 0;
    await this.playFaceWireId(wireId, leaseMs);
  }

  async flashUfs2(
    rawBytes: Uint8Array,
    options: {
      expectedBoard?: BoardManifest;
      onProgress?: (p: FlashProgress) => void;
      onAutoConnectBootloader?: () => Promise<boolean>;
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
      try {
        await this.sendChecked(UFW1_CMD.ENTER_BOOT, undefined, 2500, false);
      } catch {
        // 部分设备在收到 ENTER_BOOT 后会立即复位断开 USB，允许继续进入选口步骤
      }

      if (this.transport.channel === 'webserial' || this.transport.channel === 'webusb') {
        await this.transport.disconnect();
        emit({
          stage: 'entering-boot',
          percent: 10,
          message: '设备已重启进 Bootloader，正在尝试自动重连已授权端口…',
        });
        const autoConnected = (await options.onAutoConnectBootloader?.()) ?? false;
        if (!autoConnected) {
          emit({
            stage: 'waiting-boot-port',
            percent: 12,
            message: '设备已进入 USB Update（30 秒等待窗口），请点击下方按钮选择 Bootloader 设备',
          });
          if (!options.onWaitBootloaderPort) {
            throw new Error('直连模式需要二次选择 Bootloader 设备');
          }
          await options.onWaitBootloaderPort();
        }
      }
      session = await this.handshake();
      if (!session.isBootloader) {
        throw new Error('设备未能进入 Bootloader 模式，请重试');
      }
    }

    emit({ stage: 'erasing', percent: 18, message: '正在接管 Bootloader 并验证 144 B 签名清单…' });
    await this.sendChecked(UFW1_CMD.TAKEOVER, undefined, 3000, false);
    await this.sendChecked(UFW1_CMD.BEGIN, pkg.manifestBytes, 10000, false);

    const chunks = sliceUfs2WriteChunks(pkg.bodyBytes);
    let written = 0;
    const total = pkg.bodyBytes.length;

    try {
      for (const chunk of chunks) {
        // 首条记录认证后 Boot 会执行扇区擦除，预留 10 s 超时并支持重试
        let lastErr: unknown;
        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            await this.sendChecked(
              UFW1_CMD.WRITE,
              buildWritePayload(chunk.offset, chunk.data),
              10000,
              false,
            );
            lastErr = null;
            break;
          } catch (err) {
            lastErr = err;
          }
        }
        if (lastErr) {
          throw new Error(
            `写入固件分片失败（offset=${chunk.offset}）：${lastErr instanceof Error ? lastErr.message : String(lastErr)}`,
          );
        }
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

      emit({ stage: 'committing', percent: 95, message: '正在校验整包 SHA-256 与签名并提交启动…' });
      await this.sendChecked(UFW1_CMD.COMMIT, undefined, 15000, false);
    } catch (err) {
      await this.sendChecked(UFW1_CMD.ABORT, undefined, 2000, false).catch(() => {});
      throw err;
    }

    emit({ stage: 'done', percent: 100, message: '固件烧录完成，设备正在重启进入新固件！' });
    return { pkg, warnings: validation.warnings };
  }

  /**
   * 在 Bootloader 模式下主动发送 0x09 RUN_APP 退出恢复态并返回已安装应用
   */
  async runAppFromBootloader(): Promise<void> {
    await this.sendChecked(UFW1_CMD.RUN_APP, undefined, 2500, false);
  }
}
