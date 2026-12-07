import {
  BUILTIN_TAGS_FACTORY,
  FACE_WIRE_AUTO,
  type ClockColorMode,
} from '@peekbit/protocol';

export type PreviewScreenMode = 'home' | 'face' | 'agent';
export type SpriteName = 'ghost' | 'heart' | 'invader' | 'mushroom' | 'cat' | 'star' | 'coffee';

export interface ClockElementColor {
  mode: ClockColorMode; // 0=继承默认, 1=纯色, 2=上下渐变
  topHex: string;
  bottomHex: string;
}

export interface BuiltinTagItem {
  id: number;
  key: string;
  name: string;
  sample: string;
  local: boolean;
  mode: 0 | 1; // 0=出厂默认, 1=自定义
  bgHex: string;
  fgHex: string;
}

export interface PersistTagItem {
  slotIndex: 0 | 1;
  tagId: 14 | 15;
  enabled: boolean;
  bgHex: string;
  fgHex: string;
  text: string;
}

export interface AgentTestChip {
  /** 0=无图标, 1=圆点, 2=时钟图标 */
  iconKind: 0 | 1 | 2;
  text: string;
  bgHex: string;
  fgHex: string;
  accentHex: string;
}

export interface AgentStatusVisual {
  stateId?: number; // 1=WORKING, 2=WAITING_CONFIRMATION, 3=COMPLETED, 4=FAILED, 5=INTERRUPTED
  statusTitle: string;
  sourceLabel: string;
  dotHex: string;
  chipBgHex: string;
  chipFgHex: string;
  barHex: string;
  textTopHex: string;
  textBottomHex: string;
  /** TLV 0x08 右侧自定义胶囊（1..3 颗，仅用于联机视觉测试） */
  customChips?: AgentTestChip[];
}

/**
 * 与 AgentTick_NV3007_279_428x142_USB 真实可修改配置表 1:1 对齐的完整状态模型
 */
export interface AppearanceConfig {
  // 预览视图切换（1:1 仿真三界面）
  previewScreen: PreviewScreenMode;

  // 0x37 / 0x38 基础设备设置
  skin: number; // 0=内置1(Quantico/Chakra), 1=内置2(Clean/Rajdhani), 2=自定义槽0, 3=自定义槽1
  animation: number; // 0=静态, 1=滚动, 2=擦除, 3=淡入淡出, 4=翻页
  savedOrientation: 0 | 1; // 0=正向, 1=旋转180°
  minuteFaceEnabled: boolean;
  minuteTriggerSecond: number; // 0..59
  durationSeconds: number; // 1..60（60=常驻表情）
  // 0x39 / 0x3A 持久化分钟表情播放列表（最多 10 项 wire_id，出厂默认为 [FACE_WIRE_AUTO]）
  minuteFacePlan: number[];

  // 0x3B / 0x3C 时钟颜色配置（默认色 + 8 元素：时十, 时个, 冒号1, 分十, 分个, 冒号2, 秒十, 秒个）
  defaultColorHex: string;
  clockColors: ClockElementColor[];

  // 0x50 / 0x51 反显卡片模式
  cardEnabled: boolean;
  cardBgHex: string;

  // 0x32 主页启用标签（1..8 与 14..15 中最多选 5 个）+ 0x52 / 0x53 底部 8 标签配色 + 0x5C / 0x5D 离线持久标签
  homeTags: number[];
  tagColors: BuiltinTagItem[];
  persistTags: [PersistTagItem, PersistTagItem];

  // 0x54 / 0x55 / 0x56 PWM 亮度与夜间整点降亮
  defaultBrightness: number; // 1..100
  nightBrightness: number; // 0..100
  nightStartHour: number; // 0..23
  nightEndHour: number; // 0..23（起止相同=关闭夜间降亮）
  offlineDimSupported: boolean;
  offlineDimEnabled: boolean;
  offlineDimBrightness: number; // 0..100（0=息屏）
  offlineDimDelaySec: number; // 10..3600
  nightPreview: boolean;

  // 0x58 / 0x59 Domain 1 表情外观与开机提示音
  faceFgHex: string;
  faceEyeHex: string;
  faceBadgeHex: string;
  badgeVisible: boolean;
  badgePos: 0 | 1 | 2 | 3; // 0=右上, 1=右下, 2=左上, 3=左下
  startupBeep: boolean;

  // 0x60 STATUS_SET v2 TLV 运行期 Agent 状态页样式（不写片上 Flash）
  agentStyle: AgentStatusVisual;

  // 本地预览字体族（对应 4 个字体槽显示）
  fontA: string;
}

export interface FontTunerParams {
  fontFamily: string;
  fontSize: number;
  scaleX: number;
  weight: number;
  offsetY: number;
  threshold: number;
}

export interface EditableFontSource {
  fileName?: string;
  rawBytes?: Uint8Array;
  params: FontTunerParams;
}

export interface FontSlotItem {
  builtin: boolean;
  name: string;
  ff: string;
  sfntBytes?: Uint8Array;
  crc32c?: number;
  previewStripUrl?: string;
  glyphUrls?: string[];
  /** 本地可二次编辑原始工程源（仅本地保存/导入保留，不写入硬件或上传社区） */
  source?: EditableFontSource;
}

export type MediaCropAspect = 'full' | 'square';

export interface MediaEditParams {
  cropAspect: MediaCropAspect;
  zoom: number;
  panX: number;
  panY: number;
  fitMode: 'contain' | 'cover';
  rotateDeg: 0 | 90 | 180 | 270;
  dither: 'none' | 'floyd';
  brightnessOffset: number;
  maxFrames: number;
  fps: number;
}

export interface EditableMediaSource {
  fileName: string;
  mimeType: string;
  rawBytes: Uint8Array;
  params: MediaEditParams;
}

export interface MediaSlotItem {
  kind: 'sgpk' | 'face' | 'spr' | 'grad';
  slotIndex?: number;
  name?: string;
  fps?: number;
  paletteRgb565?: Uint16Array;
  frames?: Uint8Array[];
  previewUrls?: string[];
  encodedBytes?: number;
  sprite?: SpriteName;
  color?: string;
  gradient?: string;
  gif?: boolean;
  override?: Record<string, string>;
  /** 本地可二次编辑原始工程源（仅本地保存/导入保留，不写入硬件或上传社区） */
  source?: EditableMediaSource;
}

const CN = '〇一二三四五六七八九十';
const CN_M = ['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '冬', '腊'];

function cnDay(d: number): string {
  if (d === 10) return '初十';
  if (d === 20) return '二十';
  if (d === 30) return '三十';
  if (d < 10) return '初' + CN[d];
  if (d < 20) return '十' + CN[d - 10];
  return '廿' + CN[d - 20];
}

export function getLunarText(d: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', {
      month: 'long',
      day: 'numeric',
    }).formatToParts(d);
    let m = parts.find((x) => x.type === 'month')?.value ?? '';
    const dd = Number.parseInt(parts.find((x) => x.type === 'day')?.value ?? '0', 10);
    if (/\d/.test(m)) {
      m = CN_M[Number.parseInt(m, 10) - 1] + '月';
    }
    if (!m || !dd) return '农历十月二十';
    return '农历' + m + cnDay(dd);
  } catch {
    return '农历十月二十';
  }
}

export function buildDefaultAppearance(now: Date = new Date()): AppearanceConfig {
  const dateText = `${now.getMonth() + 1}/${now.getDate()}`;
  const weekText = '周' + '日一二三四五六'[now.getDay()];
  const lunarText = getLunarText(now);

  return {
    previewScreen: 'home',
    skin: 0,
    animation: 1, // 滚动
    savedOrientation: 0,
    minuteFaceEnabled: true,
    minuteTriggerSecond: 10,
    durationSeconds: 15,
    minuteFacePlan: [FACE_WIRE_AUTO],

    defaultColorHex: '#ffffff',
    clockColors: Array.from({ length: 8 }, () => ({
      mode: 0 as const,
      topHex: '#ffffff',
      bottomHex: '#ffffff',
    })),

    cardEnabled: false,
    cardBgHex: '#ffffff',

    homeTags: [1, 2, 3],
    tagColors: BUILTIN_TAGS_FACTORY.map((t) => ({
      id: t.id,
      key: t.key,
      name: t.name,
      sample:
        t.id === 1 ? dateText : t.id === 2 ? weekText : t.id === 3 ? lunarText : t.sample,
      local: t.local,
      mode: 0 as const,
      bgHex: t.bgHex,
      fgHex: t.fgHex,
    })),
    persistTags: [
      { slotIndex: 0, tagId: 14, enabled: false, bgHex: '#425963', fgHex: '#ffffff', text: '' },
      { slotIndex: 1, tagId: 15, enabled: false, bgHex: '#425963', fgHex: '#ffffff', text: '' },
    ],

    defaultBrightness: 100,
    nightBrightness: 20,
    nightStartHour: 0,
    nightEndHour: 0,
    offlineDimSupported: true,
    offlineDimEnabled: false,
    offlineDimBrightness: 0,
    offlineDimDelaySec: 30,
    nightPreview: false,

    faceFgHex: '#e7e7e8',
    faceEyeHex: '#121212',
    faceBadgeHex: '#ff5b1c',
    badgeVisible: true,
    badgePos: 0,
    startupBeep: true,

    agentStyle: {
      stateId: 1,
      statusTitle: '工作中',
      sourceLabel: 'Codex',
      dotHex: '#58b4ff',
      chipBgHex: '#21252b',
      chipFgHex: '#ffffff',
      barHex: '#45b7ff',
      textTopHex: '#ffffff',
      textBottomHex: '#86d2ff',
      customChips: [
        {
          iconKind: 1,
          text: 'Codex',
          bgHex: '#21252b',
          fgHex: '#ffffff',
          accentHex: '#58b4ff',
        },
        {
          iconKind: 2,
          text: '15s',
          bgHex: '#21252b',
          fgHex: '#ffffff',
          accentHex: '#ffffff',
        },
      ],
    },

    fontA: "'Chakra Petch'",
  };
}

export function isDarkHex(hex: string): boolean {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b < 70;
}

export const CLOCK_ANIMATION_LABELS: Array<{ id: number; label: string }> = [
  { id: 0, label: '静态' },
  { id: 1, label: '滚动' },
  { id: 2, label: '擦除' },
  { id: 3, label: '淡入淡出' },
  { id: 4, label: '翻页' },
];

export const CLOCK_ELEMENT_LABELS = [
  '时十',
  '时个',
  '冒号1',
  '分十',
  '分个',
  '冒号2',
  '秒十',
  '秒个',
] as const;

export const BADGE_POS_LABELS = ['右上', '右下', '左上', '左下'] as const;
