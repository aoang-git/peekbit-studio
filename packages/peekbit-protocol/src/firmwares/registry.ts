import type { SupportedAppId } from '../boards/types';

/**
 * GET_CAPS.features 32 位能力掩码（与 NV3007_CLOCK_USB_UFW1.md 对齐）
 */
export const UFW1_FEATURES = {
  CLOCK: 1 << 0,
  FACE_ACTION: 1 << 1,
  AGENT: 1 << 2,
  RESOURCE: 1 << 3,
  THEME_SETTINGS: 1 << 4,
  CLOCK_CARD: 1 << 5,
  CUSTOM_ASCII_TAG: 1 << 6,
  TAG_COLOR_PROFILE: 1 << 7,
  PWM_BRIGHTNESS: 1 << 8,
  BUZZER: 1 << 9,
  FACE_EXT_DOMAIN1: 1 << 10,
  SGPK3_SFNT2: 1 << 11,
  CUSTOM_SOURCE_LABEL: 1 << 12,
  AGENT_GROUP_V2: 1 << 13,
  PERSIST_TAGS: 1 << 14,
  UTF8_CHARSET_AND_AGENT_CUSTOM: 1 << 15,
  ALL_V2: 0x0000ffff,
} as const;

export interface FirmwarePanelBinding {
  firmwareId: string;
  panelId: string;
  displayName: string;
  boardId: string;
  appId: SupportedAppId;
  version: string;
  summary: string;
  defaultFeatures: number;
}

/**
 * 当前已开发完毕的固件与配置面板绑定唯一注册表。
 * 后续新增固件（如 hw-monitor 或 mini-169 固件）在此追加绑定项即可自动切换专属面板。
 */
export const FIRMWARE_ID_AGENT_TICK = 'AgentTick_NV3007_279_428x142_USB';

const FIRMWARE_BINDINGS: readonly FirmwarePanelBinding[] = [
  {
    firmwareId: FIRMWARE_ID_AGENT_TICK,
    panelId: FIRMWARE_ID_AGENT_TICK,
    displayName: FIRMWARE_ID_AGENT_TICK,
    boardId: 'bar-279',
    appId: 'clock-agent-frames',
    version: 'v2.4.0',
    summary: '主时钟 / 带表情时钟 / Agent Group v2 三态固件（支持 SGPK v3 与双槽 SFNT v2）',
    defaultFeatures: UFW1_FEATURES.ALL_V2,
  },
];

export const FirmwareRegistry = {
  getAll(): readonly FirmwarePanelBinding[] {
    return FIRMWARE_BINDINGS;
  },

  getByBoardId(boardId: string): FirmwarePanelBinding[] {
    return FIRMWARE_BINDINGS.filter((f) => f.boardId === boardId);
  },

  getById(firmwareId: string): FirmwarePanelBinding | undefined {
    return FIRMWARE_BINDINGS.find((f) => f.firmwareId === firmwareId);
  },

  /**
   * 按握手识别到的 boardId 匹配默认绑定的固件面板
   */
  resolveForBoard(boardId: string): FirmwarePanelBinding | undefined {
    return FIRMWARE_BINDINGS.find((f) => f.boardId === boardId);
  },
};
