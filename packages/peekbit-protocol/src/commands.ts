/**
 * 协议核心载荷编解码器（严格小端 LE，100% 对齐 NV3007_CLOCK_USB_UFW1.md）
 */

export interface HelloInfo {
  role: number; // 0 = Bootloader, 1 = App
  valid: boolean;
  uidHex: string;
  product: number;
  hardware: number;
  fwVer: number;
  appBase: number;
  appCapacity: number;
  reservedCrc: number;
  bootVer: number;
  layout: number;
  installedAppVer: number;
}

export interface Ufs2DeviceInfo {
  magic: string;
  series: number;
  keyId: number;
}

export interface DeviceCaps {
  version: number;
  profile: number; // 1 = FRAMES, 2 = PROC
  width: number;
  height: number;
  maxPayload: number;
  minuteLimit: number;
  playlistLimit: number;
  catalogGen: number;
  clockVer: number;
  faceVer: number;
  agentVer: number;
  resourceVer: number;
  features: number;
  faceSlotBytes: number;
  fontSlotBytes: number;
  leaseMinMs: number;
  leaseMaxMs: number;
  leaseDefaultMs: number;
  renewDefaultMs: number;
  statusMask: number;
}

export interface DeviceStatusV2 {
  layout: number;
  leaseActive: boolean;
  statusCode: number;
  confidence: number;
  faceWireId: number;
  epoch: number;
  stateSeq: number;
  agentInstance: number;
  elapsedSec: number;
  remainingLeaseMs: number;
  lastError: number;
  styleFlags: number;
  label: string;
}

/** 0x37 GET_DEVICE_SETTINGS（15 B，wire schema 3） */
export interface DeviceSettingsData {
  schema: number;
  storageStatus: number;
  minuteFaceEnabled: boolean;
  minuteTriggerSecond: number;
  colorRgb565: number;
  colorHex: string;
  skin: number; // 0=内置1, 1=内置2, 2=自定义槽0, 3=自定义槽1
  animation: number; // 0=静态, 1=滚动, 2=擦除, 3=淡入淡出, 4=翻页
  savedOrientation: number; // 0=正向, 1=旋转180°
  activeOrientation: number;
  durationSeconds: number; // 1..60（60=常驻表情）
  generation: number;
}

/** 0x3B/0x3C 时钟 8 元素配色：时十, 时个, 冒号1, 分十, 分个, 冒号2, 秒十, 秒个 */
export type ClockColorMode = 0 | 1 | 2; // 0=继承默认, 1=纯色, 2=上下渐变

export interface ClockColorEntry {
  mode: ClockColorMode;
  topRgb565: number;
  bottomRgb565: number;
  topHex: string;
  bottomHex: string;
}

export interface ClockColorProfileData {
  schema: number;
  storageStatus: number;
  defaultRgb565: number;
  defaultHex: string;
  entries: ClockColorEntry[]; // 固定 8 项
  generation: number;
}

/** 0x50 GET_CLOCK_STYLE（9 B） */
export interface ClockStyleConfig {
  schema: number;
  storageStatus: number;
  cardEnabled: boolean;
  cardBgRgb565: number;
  cardBgHex: string;
  generation: number;
}

/** 0x52/0x53 底部 8 个内置标签配色（1日期..8网速） */
export interface TagColorEntry {
  mode: 0 | 1; // 0=出厂默认, 1=自定义
  bgRgb565: number;
  fgRgb565: number;
  bgHex: string;
  fgHex: string;
}

export interface TagColorProfileData {
  schema: number;
  storageStatus: number;
  entries: TagColorEntry[]; // 固定 8 项
  generation: number;
}

/** 0x54 GET_BRIGHTNESS（schema 1: 12 B；schema 2: 16 B） */
export interface BrightnessConfig {
  schema: number;
  storageStatus: number;
  defaultBrightness: number; // 1..100
  nightBrightness: number; // 0..100
  nightStartHour: number; // 0..23
  nightEndHour: number; // 0..23（start == end 关闭夜间降亮）
  activeBrightness: number;
  flags: number; // bit0=当前夜间时段, bit1=预览覆盖中, bit2=断联降亮中
  generation: number;
  offlineDimSupported: boolean;
  offlineDimEnabled: boolean;
  offlineDimBrightness: number; // 0..100 (0=息屏)
  offlineDimDelaySec: number; // 10..3600
}

/** 0x58 GET_FACE_EXT（15 B，Domain 1） */
export interface FaceExtConfig {
  schema: number;
  storageStatus: number;
  faceFgRgb565: number;
  faceEyeRgb565: number;
  faceBadgeRgb565: number;
  faceFgHex: string;
  faceEyeHex: string;
  faceBadgeHex: string;
  badgeVisible: boolean;
  badgePos: number; // 0=右上, 1=右下, 2=左上, 3=左下
  startupBeep: boolean;
  generation: number;
}

/**
 * 固件内置 8 标签出厂默认配色（对齐 NV3007_CLOCK_USB_UFW1.md）
 */
export const BUILTIN_TAGS_FACTORY = [
  { id: 1, key: 'date', name: '日期', sample: '11/28', bgHex: '#e73831', fgHex: '#ffffff', local: true },
  { id: 2, key: 'week', name: '星期', sample: '周六', bgHex: '#18aa5a', fgHex: '#ffffff', local: true },
  { id: 3, key: 'lunar', name: '农历', sample: '农历十月', bgHex: '#219aff', fgHex: '#ffffff', local: true },
  { id: 4, key: 'weather', name: '天气', sample: '晴 22℃', bgHex: '#0096ad', fgHex: '#ffffff', local: false },
  { id: 5, key: 'fans', name: '粉丝', sample: '12.8k', bgHex: '#7b4dff', fgHex: '#ffffff', local: false },
  { id: 6, key: 'hardware', name: '硬件', sample: 'CPU 42℃', bgHex: '#f77d00', fgHex: '#ffffff', local: false },
  { id: 7, key: 'ip', name: 'IP', sample: '192.168.1.8', bgHex: '#425963', fgHex: '#ffffff', local: false },
  { id: 8, key: 'net', name: '网速', sample: '1.2M/s', bgHex: '#e7ebef', fgHex: '#111111', local: false },
] as const;

export function hexToRgb565(hex: string): number {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const val = Number.parseInt(full, 16);
  const r = (val >> 16) & 0xff;
  const g = (val >> 8) & 0xff;
  const b = val & 0xff;
  return (((r & 0xf8) << 8) | ((g & 0xfc) << 3) | (b >> 3)) & 0xffff;
}

export function rgb565ToHex(rgb565: number): string {
  const r5 = (rgb565 >> 11) & 0x1f;
  const g6 = (rgb565 >> 5) & 0x3f;
  const b5 = rgb565 & 0x1f;
  const r = (r5 << 3) | (r5 >> 2);
  const g = (g6 << 2) | (g6 >> 4);
  const b = (b5 << 3) | (b5 >> 2);
  return (
    '#' +
    [r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('')
  );
}

export function formatVersionU32(ver: number): string {
  const major = (ver >>> 16) & 0xff;
  const minor = (ver >>> 8) & 0xff;
  const patch = ver & 0xff;
  if (major === 0 && minor === 0 && patch === 0) return 'v0.0.0';
  return `v${major}.${minor}.${patch}`;
}

export function buildHelloPayload(nonce: number): Uint8Array {
  const buf = new Uint8Array(4);
  new DataView(buf.buffer).setUint32(0, nonce >>> 0, true);
  return buf;
}

export function parseHelloResponse(data: Uint8Array): HelloInfo {
  if (data.length < 50) {
    throw new Error(`HELLO 响应长度不足：${data.length} B（期望 50 B）`);
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const uidBytes = data.subarray(2, 14);
  const uidHex = Array.from(uidBytes)
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join('');

  return {
    role: view.getUint8(0),
    valid: view.getUint8(1) !== 0,
    uidHex,
    product: view.getUint32(14, true),
    hardware: view.getUint32(18, true),
    fwVer: view.getUint32(22, true),
    appBase: view.getUint32(26, true),
    appCapacity: view.getUint32(30, true),
    reservedCrc: view.getUint32(34, true),
    bootVer: view.getUint32(38, true),
    layout: view.getUint32(42, true),
    installedAppVer: view.getUint32(46, true),
  };
}

export function parseUfs2InfoResponse(data: Uint8Array): Ufs2DeviceInfo {
  if (data.length < 12) {
    throw new Error(`UFS2_INFO 响应长度不足：${data.length} B（期望 12 B）`);
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const magic = String.fromCharCode(data[0], data[1], data[2], data[3]);
  return {
    magic,
    series: view.getUint32(4, true),
    keyId: view.getUint32(8, true),
  };
}

export function parseGetCapsResponse(data: Uint8Array): DeviceCaps {
  if (data.length < 40) {
    throw new Error(`GET_CAPS 响应长度不足：${data.length} B（期望 40 B）`);
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return {
    version: view.getUint8(0),
    profile: view.getUint8(1),
    width: view.getUint16(2, true),
    height: view.getUint16(4, true),
    maxPayload: view.getUint16(6, true),
    minuteLimit: view.getUint8(8),
    playlistLimit: view.getUint8(9),
    catalogGen: view.getUint32(10, true),
    clockVer: view.getUint8(14),
    faceVer: view.getUint8(15),
    agentVer: view.getUint8(16),
    resourceVer: view.getUint8(17),
    features: view.getUint32(18, true),
    faceSlotBytes: view.getUint32(22, true),
    fontSlotBytes: view.getUint32(26, true),
    leaseMinMs: view.getUint16(30, true),
    leaseMaxMs: view.getUint16(32, true),
    leaseDefaultMs: view.getUint16(34, true),
    renewDefaultMs: view.getUint16(36, true),
    statusMask: view.getUint16(38, true),
  };
}

export function parseGetStatusResponse(data: Uint8Array): DeviceStatusV2 {
  if (data.length < 32) {
    throw new Error(`GET_STATUS 响应长度不足：${data.length} B（期望 >= 32 B）`);
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const labelLen = view.getUint8(31);
  const labelBytes = data.subarray(32, 32 + labelLen);
  const label = new TextDecoder('utf-8').decode(labelBytes);
  return {
    layout: view.getUint8(0),
    leaseActive: view.getUint8(1) !== 0,
    statusCode: view.getUint8(2),
    confidence: view.getUint8(3),
    faceWireId: view.getUint32(4, true),
    epoch: view.getUint32(8, true),
    stateSeq: view.getUint32(12, true),
    agentInstance: view.getUint32(16, true),
    elapsedSec: view.getUint32(20, true),
    remainingLeaseMs: view.getUint32(24, true),
    lastError: view.getUint16(28, true),
    styleFlags: view.getUint8(30),
    label,
  };
}

/** 0x30 SET_TIME：8 B (year-2000, month, day, weekday 1..7, hour, min, sec, 0) */
export function buildSetTimePayload(date: Date = new Date()): Uint8Array {
  const year = Math.max(0, Math.min(99, date.getFullYear() - 2000));
  const weekday = date.getDay() === 0 ? 7 : date.getDay();
  return new Uint8Array([
    year,
    date.getMonth() + 1,
    date.getDate(),
    weekday,
    date.getHours(),
    date.getMinutes(),
    date.getSeconds(),
    0,
  ]);
}

/** 0x32 SET_HOME：skin(u8) + count(u8, 0..5) + tags[count] */
export function buildSetHomePayload(skin: number, tags: number[]): Uint8Array {
  const unique = Array.from(new Set(tags)).slice(0, 5);
  const buf = new Uint8Array(2 + unique.length);
  buf[0] = skin & 0xff;
  buf[1] = unique.length & 0xff;
  unique.forEach((tag, idx) => {
    buf[2 + idx] = tag & 0xff;
  });
  return buf;
}

/** 0x33 SET_TAG：tag_id(u8) + type(u8) + ttl_s(u16 LE) + text_ascii */
export function buildSetTagPayload(
  tagId: number,
  type: number,
  ttlSeconds: number,
  textAscii = '',
): Uint8Array {
  const textBytes = new TextEncoder().encode(textAscii);
  const buf = new Uint8Array(4 + textBytes.length);
  const view = new DataView(buf.buffer);
  view.setUint8(0, tagId & 0xff);
  view.setUint8(1, type & 0xff);
  view.setUint16(2, ttlSeconds & 0xffff, true);
  if (textBytes.length > 0) {
    buf.set(textBytes, 4);
  }
  return buf;
}

/** 0x36 SET_CLOCK_ANIM：1 B mode(u8)：0=静态, 1=滚动, 2=擦除, 3=淡入淡出, 4=翻页 */
export function buildSetClockAnimPayload(mode: number): Uint8Array {
  return new Uint8Array([mode & 0xff]);
}

/** 0x37 GET_DEVICE_SETTINGS（15 B） */
export function parseGetDeviceSettingsResponse(data: Uint8Array): DeviceSettingsData {
  if (data.length < 15) {
    throw new Error(`GET_DEVICE_SETTINGS 响应长度不足：${data.length} B（期望 15 B）`);
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const colorRgb565 = view.getUint16(4, true);
  return {
    schema: view.getUint8(0),
    storageStatus: view.getUint8(1),
    minuteFaceEnabled: view.getUint8(2) !== 0,
    minuteTriggerSecond: view.getUint8(3),
    colorRgb565,
    colorHex: rgb565ToHex(colorRgb565),
    skin: view.getUint8(6),
    animation: view.getUint8(7),
    savedOrientation: view.getUint8(8),
    activeOrientation: view.getUint8(9),
    durationSeconds: view.getUint8(10),
    generation: view.getUint32(11, true),
  };
}

/** 0x38 SET_DEVICE_SETTINGS（13 B，wire schema 4） */
export function buildSetDeviceSettingsPayload(params: {
  minuteFaceEnabled: boolean;
  minuteTriggerSecond: number;
  colorRgb565: number;
  skin: number;
  animation: number;
  savedOrientation: number;
  durationSeconds: number;
  fontCrc?: number;
}): Uint8Array {
  const buf = new Uint8Array(13);
  const view = new DataView(buf.buffer);
  view.setUint8(0, 4); // wire schema 4
  view.setUint8(1, params.minuteFaceEnabled ? 1 : 0);
  view.setUint8(2, Math.max(0, Math.min(59, Math.round(params.minuteTriggerSecond))));
  view.setUint16(3, params.colorRgb565 & 0xffff, true);
  view.setUint8(5, params.skin & 0xff);
  view.setUint8(6, params.animation & 0xff);
  view.setUint8(7, params.savedOrientation ? 1 : 0);
  view.setUint8(8, Math.max(1, Math.min(60, Math.round(params.durationSeconds))));
  view.setUint32(9, (params.fontCrc ?? 0) >>> 0, true);
  return buf;
}

/** 0x3B GET_CLOCK_COLOR_PROFILE（48 B） */
export function parseGetClockColorProfileResponse(data: Uint8Array): ClockColorProfileData {
  if (data.length < 48) {
    throw new Error(`GET_CLOCK_COLOR_PROFILE 响应长度不足：${data.length} B（期望 48 B）`);
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const defaultRgb565 = view.getUint16(2, true);
  const entries: ClockColorEntry[] = [];
  for (let i = 0; i < 8; i++) {
    const base = 4 + i * 5;
    const mode = view.getUint8(base) as ClockColorMode;
    const topRgb565 = view.getUint16(base + 1, true);
    const bottomRgb565 = view.getUint16(base + 3, true);
    entries.push({
      mode,
      topRgb565,
      bottomRgb565,
      topHex: rgb565ToHex(topRgb565),
      bottomHex: rgb565ToHex(bottomRgb565),
    });
  }
  return {
    schema: view.getUint8(0),
    storageStatus: view.getUint8(1),
    defaultRgb565,
    defaultHex: rgb565ToHex(defaultRgb565),
    entries,
    generation: view.getUint32(44, true),
  };
}

/** 0x3C SET_CLOCK_COLOR_PROFILE（43 B，schema 1） */
export function buildSetClockColorProfilePayload(
  defaultRgb565: number,
  entries: Array<{ mode: ClockColorMode; topRgb565: number; bottomRgb565: number }>,
): Uint8Array {
  if (entries.length !== 8) {
    throw new Error(`SET_CLOCK_COLOR_PROFILE 需要 8 项，当前为 ${entries.length}`);
  }
  const buf = new Uint8Array(43);
  const view = new DataView(buf.buffer);
  view.setUint8(0, 1);
  view.setUint16(1, defaultRgb565 & 0xffff, true);
  for (let i = 0; i < 8; i++) {
    const e = entries[i];
    const base = 3 + i * 5;
    view.setUint8(base, e.mode);
    if (e.mode === 0) {
      view.setUint16(base + 1, 0, true);
      view.setUint16(base + 3, 0, true);
    } else if (e.mode === 1) {
      view.setUint16(base + 1, e.topRgb565 & 0xffff, true);
      view.setUint16(base + 3, e.topRgb565 & 0xffff, true);
    } else {
      view.setUint16(base + 1, e.topRgb565 & 0xffff, true);
      view.setUint16(base + 3, e.bottomRgb565 & 0xffff, true);
    }
  }
  return buf;
}

/** 0x44 PLAYLIST_SET：mode(u8) + count(u8) + wire_ids[count](u32 LE) */
export function buildPlaylistSetPayload(mode: number, wireIds: number[]): Uint8Array {
  const buf = new Uint8Array(2 + wireIds.length * 4);
  const view = new DataView(buf.buffer);
  view.setUint8(0, mode & 0xff);
  view.setUint8(1, wireIds.length & 0xff);
  wireIds.forEach((id, i) => {
    view.setUint32(2 + i * 4, id >>> 0, true);
  });
  return buf;
}

export const FACE_WIRE_AUTO = 0x00000000;
export const FACE_WIRE_RANDOM = 0xffffffff;
export const FACE_WIRE_CUSTOM_BASE = 0x03000001;
export const MINUTE_FACE_PLAN_MAX = 10;

export function isCustomFaceWireId(wireId: number): boolean {
  const u = wireId >>> 0;
  return u >= FACE_WIRE_CUSTOM_BASE && u < FACE_WIRE_CUSTOM_BASE + 32;
}

export function customSlotIndexFromWireId(wireId: number): number | null {
  if (!isCustomFaceWireId(wireId)) return null;
  return (wireId >>> 0) - FACE_WIRE_CUSTOM_BASE;
}

export function customWireIdFromSlotIndex(slotIndex: number): number {
  return (FACE_WIRE_CUSTOM_BASE + Math.max(0, Math.min(31, Math.trunc(slotIndex)))) >>> 0;
}

/** 0x39 GET_MINUTE_FACE_PLAN（51 B，schema 2） */
export interface MinuteFacePlanData {
  schema: number;
  storageStatus: number;
  count: number;
  ids: number[];
  generation: number;
  facePackCrc: number;
}

export function parseGetMinuteFacePlanResponse(data: Uint8Array): MinuteFacePlanData {
  if (data.length < 51) {
    throw new Error(`GET_MINUTE_FACE_PLAN 响应长度不足：${data.length} B（期望 51 B）`);
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const count = Math.min(MINUTE_FACE_PLAN_MAX, view.getUint8(2));
  const ids: number[] = [];
  for (let i = 0; i < count; i++) {
    ids.push(view.getUint32(3 + i * 4, true));
  }
  return {
    schema: view.getUint8(0),
    storageStatus: view.getUint8(1),
    count,
    ids,
    generation: view.getUint32(43, true),
    facePackCrc: view.getUint32(47, true),
  };
}

/** 0x3A SET_MINUTE_FACE_PLAN（6 + 4*count B，schema 2；count=0 恢复出厂 AUTO） */
export function buildSetMinuteFacePlanPayload(
  ids: number[],
  facePackCrc = 0,
): Uint8Array {
  const clamped = ids.slice(0, MINUTE_FACE_PLAN_MAX).map((id) => id >>> 0);
  const hasCustom = clamped.some((id) => isCustomFaceWireId(id));
  const buf = new Uint8Array(6 + clamped.length * 4);
  const view = new DataView(buf.buffer);
  view.setUint8(0, 2); // wire schema 2
  view.setUint8(1, clamped.length & 0xff);
  view.setUint32(2, hasCustom ? (facePackCrc >>> 0) : 0, true);
  clamped.forEach((id, idx) => {
    view.setUint32(6 + idx * 4, id, true);
  });
  return buf;
}

export type FaceCatalogKind = 'auto' | 'builtin-face' | 'builtin-icon' | 'custom';

export interface FaceCatalogItem {
  wireId: number;
  slotHandle: number;
  caps: number;
  key: string;
  kind: FaceCatalogKind;
}

export interface FaceCatalogPage {
  nextCursor: number;
  entries: FaceCatalogItem[];
}

/** 未连机时的默认内置表情目录兜底（对齐固件 FRAMES 内置表，连机后由 0x41 实机目录覆盖） */
export const DEFAULT_BUILTIN_FACE_CATALOG: readonly FaceCatalogItem[] = [
  { wireId: 0x01000001, slotHandle: 1, caps: 3, key: 'idle', kind: 'builtin-face' },
  { wireId: 0x01000102, slotHandle: 2, caps: 3, key: 'smile', kind: 'builtin-face' },
  { wireId: 0x01000018, slotHandle: 3, caps: 3, key: 'angry', kind: 'builtin-face' },
  { wireId: 0x0100001a, slotHandle: 4, caps: 3, key: 'sad', kind: 'builtin-face' },
  { wireId: 0x01000105, slotHandle: 5, caps: 3, key: 'cry', kind: 'builtin-face' },
  { wireId: 0x01000003, slotHandle: 6, caps: 3, key: 'surprised', kind: 'builtin-face' },
  { wireId: 0x01000107, slotHandle: 7, caps: 3, key: 'investigate', kind: 'builtin-face' },
  { wireId: 0x01000108, slotHandle: 8, caps: 3, key: 'yawn', kind: 'builtin-face' },
  { wireId: 0x01000109, slotHandle: 9, caps: 3, key: 'sigh', kind: 'builtin-face' },
  { wireId: 0x01000013, slotHandle: 10, caps: 3, key: 'laughing', kind: 'builtin-face' },
];

/** 0x41 GET_FACE_CATALOG 请求（1 B）：cursor(u8) */
export function buildGetFaceCatalogPayload(cursor: number): Uint8Array {
  return new Uint8Array([cursor & 0xff]);
}

/** 0x41 GET_FACE_CATALOG 响应：[next_cursor:u8, count:u8, (wire_id:u32, handle:u8, caps:u8, key_len:u8, key[])*] */
export function parseGetFaceCatalogResponse(data: Uint8Array): FaceCatalogPage {
  if (data.length < 2) {
    throw new Error(`GET_FACE_CATALOG 响应长度不足：${data.length} B（期望 >= 2 B）`);
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const decoder = new TextDecoder('ascii');
  const nextCursor = view.getUint8(0);
  const count = view.getUint8(1);
  const entries: FaceCatalogItem[] = [];
  let offset = 2;

  for (let i = 0; i < count; i++) {
    if (offset + 7 > data.length) {
      throw new Error(`GET_FACE_CATALOG 第 ${i} 项头部截断`);
    }
    const wireId = view.getUint32(offset, true);
    const slotHandle = view.getUint8(offset + 4);
    const caps = view.getUint8(offset + 5);
    const keyLen = view.getUint8(offset + 6);
    offset += 7;
    if (offset + keyLen > data.length) {
      throw new Error(`GET_FACE_CATALOG 第 ${i} 项 key 截断`);
    }
    const key = keyLen > 0 ? decoder.decode(data.subarray(offset, offset + keyLen)) : '';
    offset += keyLen;

    const kindByte = (wireId >>> 24) & 0xff;
    let kind: FaceCatalogKind = 'builtin-face';
    if (wireId === FACE_WIRE_AUTO) {
      kind = 'auto';
    } else if (isCustomFaceWireId(wireId)) {
      kind = 'custom';
    } else if (kindByte === 0x02) {
      kind = 'builtin-icon';
    }
    entries.push({ wireId, slotHandle, caps, key, kind });
  }

  return { nextCursor, entries };
}

/** 0x50 GET_CLOCK_STYLE（9 B） */
export function parseGetClockStyleResponse(data: Uint8Array): ClockStyleConfig {
  if (data.length < 9) {
    throw new Error(`GET_CLOCK_STYLE 响应长度不足：${data.length} B（期望 9 B）`);
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const cardBgRgb565 = view.getUint16(3, true);
  return {
    schema: view.getUint8(0),
    storageStatus: view.getUint8(1),
    cardEnabled: view.getUint8(2) !== 0,
    cardBgRgb565,
    cardBgHex: rgb565ToHex(cardBgRgb565),
    generation: view.getUint32(5, true),
  };
}

/** 0x51 SET_CLOCK_STYLE（4 B）：schema(u8=1) + card_enabled(u8) + card_bg_rgb565(u16 LE) */
export function buildSetClockStylePayload(
  cardEnabled: boolean,
  cardBgRgb565: number,
): Uint8Array {
  const buf = new Uint8Array(4);
  const view = new DataView(buf.buffer);
  view.setUint8(0, 1);
  view.setUint8(1, cardEnabled ? 1 : 0);
  view.setUint16(2, cardBgRgb565 & 0xffff, true);
  return buf;
}

/** 0x52 GET_TAG_COLOR_PROFILE（46 B） */
export function parseGetTagColorProfileResponse(data: Uint8Array): TagColorProfileData {
  if (data.length < 46) {
    throw new Error(`GET_TAG_COLOR_PROFILE 响应长度不足：${data.length} B（期望 46 B）`);
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const entries: TagColorEntry[] = [];
  for (let i = 0; i < 8; i++) {
    const base = 2 + i * 5;
    const mode = (view.getUint8(base) ? 1 : 0) as 0 | 1;
    const bgRgb565 = view.getUint16(base + 1, true);
    const fgRgb565 = view.getUint16(base + 3, true);
    const factory = BUILTIN_TAGS_FACTORY[i];
    entries.push({
      mode,
      bgRgb565,
      fgRgb565,
      bgHex: mode === 1 ? rgb565ToHex(bgRgb565) : factory.bgHex,
      fgHex: mode === 1 ? rgb565ToHex(fgRgb565) : factory.fgHex,
    });
  }
  return {
    schema: view.getUint8(0),
    storageStatus: view.getUint8(1),
    entries,
    generation: view.getUint32(42, true),
  };
}

/** 0x53 SET_TAG_COLOR_PROFILE（41 B，schema 1） */
export function buildSetTagColorProfilePayload(
  entries: Array<{ mode: 0 | 1; bgRgb565: number; fgRgb565: number }>,
): Uint8Array {
  if (entries.length !== 8) {
    throw new Error(`SET_TAG_COLOR_PROFILE 需要 8 项，当前为 ${entries.length}`);
  }
  const buf = new Uint8Array(41);
  const view = new DataView(buf.buffer);
  view.setUint8(0, 1);
  for (let i = 0; i < 8; i++) {
    const e = entries[i];
    const base = 1 + i * 5;
    view.setUint8(base, e.mode);
    if (e.mode === 0) {
      view.setUint16(base + 1, 0, true);
      view.setUint16(base + 3, 0, true);
    } else {
      view.setUint16(base + 1, e.bgRgb565 & 0xffff, true);
      view.setUint16(base + 3, e.fgRgb565 & 0xffff, true);
    }
  }
  return buf;
}

export const OFFLINE_DIM_DELAY_MIN_SEC = 10;
export const OFFLINE_DIM_DELAY_MAX_SEC = 3600;
export const OFFLINE_DIM_DELAY_DEFAULT_SEC = 30;

/** 0x54 GET_BRIGHTNESS（schema 1: 12 B；schema 2: 16 B） */
export function parseGetBrightnessResponse(data: Uint8Array): BrightnessConfig {
  if (data.length < 12) {
    throw new Error(`GET_BRIGHTNESS 响应长度不足：${data.length} B（期望 >= 12 B）`);
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const schema = view.getUint8(0);
  const hasV2 = schema >= 2 && data.length >= 16;
  const rawDelay = hasV2 ? view.getUint16(14, true) : OFFLINE_DIM_DELAY_DEFAULT_SEC;
  return {
    schema,
    storageStatus: view.getUint8(1),
    defaultBrightness: view.getUint8(2),
    nightBrightness: view.getUint8(3),
    nightStartHour: view.getUint8(4),
    nightEndHour: view.getUint8(5),
    activeBrightness: view.getUint8(6),
    flags: view.getUint8(7),
    generation: view.getUint32(8, true),
    offlineDimSupported: hasV2,
    offlineDimEnabled: hasV2 && view.getUint8(12) !== 0,
    offlineDimBrightness: hasV2 ? Math.min(100, view.getUint8(13)) : 0,
    offlineDimDelaySec: Math.max(
      OFFLINE_DIM_DELAY_MIN_SEC,
      Math.min(OFFLINE_DIM_DELAY_MAX_SEC, rawDelay),
    ),
  };
}

/**
 * 0x55 SET_BRIGHTNESS：
 * - schema 1（5 B）：schema(1), default(1..100), night(0..100), start_hour(0..23), end_hour(0..23)
 * - schema 2（9 B）：追加 offline_enabled(0/1), offline_brightness(0..100), offline_delay_sec(u16 LE, 10..3600)
 */
export function buildSetBrightnessPayload(params: {
  defaultBrightness: number;
  nightBrightness: number;
  nightStartHour: number;
  nightEndHour: number;
  offlineDimEnabled?: boolean;
  offlineDimBrightness?: number;
  offlineDimDelaySec?: number;
}): Uint8Array {
  const def = Math.max(1, Math.min(100, Math.round(params.defaultBrightness)));
  const night = Math.max(0, Math.min(100, Math.round(params.nightBrightness)));
  const start = Math.max(0, Math.min(23, Math.round(params.nightStartHour)));
  const end = Math.max(0, Math.min(23, Math.round(params.nightEndHour)));
  if (params.offlineDimEnabled !== undefined) {
    const out = new Uint8Array(9);
    const view = new DataView(out.buffer);
    const delay = Math.max(
      OFFLINE_DIM_DELAY_MIN_SEC,
      Math.min(
        OFFLINE_DIM_DELAY_MAX_SEC,
        Math.round(params.offlineDimDelaySec ?? OFFLINE_DIM_DELAY_DEFAULT_SEC),
      ),
    );
    out[0] = 2;
    out[1] = def;
    out[2] = night;
    out[3] = start;
    out[4] = end;
    out[5] = params.offlineDimEnabled ? 1 : 0;
    out[6] = Math.max(0, Math.min(100, Math.round(params.offlineDimBrightness ?? 0)));
    view.setUint16(7, delay, true);
    return out;
  }
  return new Uint8Array([1, def, night, start, end]);
}

/** 0x56 SET_BRIGHTNESS_PREVIEW（2 B）：enabled(0/1), brightness(0..100; enabled=0 须为 0) */
export function buildSetBrightnessPreviewPayload(
  percent: number,
  enabled = true,
): Uint8Array {
  if (!enabled) return new Uint8Array([0, 0]);
  return new Uint8Array([1, Math.max(0, Math.min(100, Math.round(percent)))]);
}

/** 0x58 GET_FACE_EXT（15 B，Domain 1） */
export function parseGetFaceExtResponse(data: Uint8Array): FaceExtConfig {
  if (data.length < 15) {
    throw new Error(`GET_FACE_EXT 响应长度不足：${data.length} B（期望 15 B）`);
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const faceFgRgb565 = view.getUint16(2, true);
  const faceEyeRgb565 = view.getUint16(4, true);
  const faceBadgeRgb565 = view.getUint16(6, true);
  return {
    schema: view.getUint8(0),
    storageStatus: view.getUint8(1),
    faceFgRgb565,
    faceEyeRgb565,
    faceBadgeRgb565,
    faceFgHex: rgb565ToHex(faceFgRgb565),
    faceEyeHex: rgb565ToHex(faceEyeRgb565),
    faceBadgeHex: rgb565ToHex(faceBadgeRgb565),
    badgeVisible: view.getUint8(8) !== 0,
    badgePos: view.getUint8(9),
    startupBeep: view.getUint8(10) !== 0,
    generation: view.getUint32(11, true),
  };
}

/** 0x59 SET_FACE_EXT（10 B，Domain 1） */
export function buildSetFaceExtPayload(params: {
  faceFgRgb565: number;
  faceEyeRgb565: number;
  faceBadgeRgb565: number;
  badgeVisible: boolean;
  badgePos: number;
  startupBeep: boolean;
}): Uint8Array {
  const buf = new Uint8Array(10);
  const view = new DataView(buf.buffer);
  view.setUint8(0, 1);
  view.setUint16(1, params.faceFgRgb565 & 0xffff, true);
  view.setUint16(3, params.faceEyeRgb565 & 0xffff, true);
  view.setUint16(5, params.faceBadgeRgb565 & 0xffff, true);
  view.setUint8(7, params.badgeVisible ? 1 : 0);
  view.setUint8(8, Math.max(0, Math.min(3, Math.round(params.badgePos))));
  view.setUint8(9, params.startupBeep ? 1 : 0);
  return buf;
}

/** 0x06 WRITE：offset(u32 LE) + chunk_bytes */
export function buildWritePayload(offset: number, chunk: Uint8Array): Uint8Array {
  const buf = new Uint8Array(4 + chunk.length);
  new DataView(buf.buffer).setUint32(0, offset >>> 0, true);
  buf.set(chunk, 4);
  return buf;
}

const utf8Encoder = new TextEncoder();

/**
 * 过滤为固件允许的合法 BMP UTF-8（保留可打印 ASCII 0x20..0x7E 与 >= U+00A0 的 BMP 字符），
 * 并按 UTF-8 字符边界安全截断至 maxBytes 字节。
 */
export function sanitizeUtf8BmpBytes(input: string, maxBytes: number): Uint8Array {
  const chunks: Uint8Array[] = [];
  let used = 0;
  for (const ch of Array.from(input)) {
    const cp = ch.codePointAt(0) ?? 0;
    const valid =
      (cp >= 0x20 && cp <= 0x7e) ||
      (cp >= 0x00a0 && cp <= 0xffff && !(cp >= 0xd800 && cp <= 0xdfff));
    if (!valid) continue;
    const encoded = utf8Encoder.encode(ch);
    if (used + encoded.length > maxBytes) break;
    chunks.push(encoded);
    used += encoded.length;
  }
  const out = new Uint8Array(used);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

export function sanitizeUtf8BmpText(input: string, maxBytes: number): string {
  return new TextDecoder('utf-8').decode(sanitizeUtf8BmpBytes(input, maxBytes));
}

/** 0x60 STATUS_SET v2 TLV 0x08 单个右侧自定义胶囊条目 */
export interface StatusChipSpec {
  /** 0=无图标, 1=圆点, 2=时钟图标 */
  iconKind: 0 | 1 | 2;
  bgRgb565: number;
  fgRgb565: number;
  accentRgb565: number;
  text: string;
}

/** 0x60 STATUS_SET v2（22 B 核心头 + 4*count B 动作 ID + TLV 扩展，对齐 NV3007_CLOCK_USB_UFW1.md） */
export interface StatusSetV2Options {
  sourceEpoch: number;
  statusInstanceId: number;
  agentInstanceId: number;
  elapsedSec?: number;
  leaseMs: number;
  stateId: number; // 1 = WORKING, 2 = WAITING_CONFIRMATION, 3 = COMPLETED, 4 = FAILED, 5 = INTERRUPTED, 6 = UNKNOWN, 7 = WAITING, 9 = STANDBY
  confidence?: number;
  faceRepeat?: number; // 0 = LOOP_LAST, 1 = LOOP_ALL
  actionIds: number[];
  sourceLabel?: string;
  sourceDotRgb565?: number;
  chipStyle?: { bgRgb565: number; fgRgb565: number };
  statusBar?: { barRgb565: number; effect?: number; param?: number };
  statusText?: { topRgb565: number; bottomRgb565: number };
  /** TLV 0x07: 自定义左下主状态标题（1..24 B UTF-8，需固件 features bit 15） */
  customTitle?: string;
  /** TLV 0x08: 自定义右侧胶囊列表（1..3 颗，需固件 features bit 15） */
  customChips?: StatusChipSpec[];
}

export function buildStatusSetV2Payload(opts: StatusSetV2Options): Uint8Array {
  const tlvs: Uint8Array[] = [];

  // stateId === 9 (STANDBY) 规范不携带任何 TLV
  if (opts.stateId !== 9) {
    if (opts.sourceLabel) {
      const labelBytes = sanitizeUtf8BmpBytes(opts.sourceLabel, 16);
      if (labelBytes.length > 0 && labelBytes.some((b) => b !== 0x20)) {
        const t = new Uint8Array(2 + labelBytes.length);
        t[0] = 0x01;
        t[1] = labelBytes.length;
        t.set(labelBytes, 2);
        tlvs.push(t);
      }
    }
    if (opts.sourceDotRgb565 !== undefined) {
      const t = new Uint8Array(4);
      const v = new DataView(t.buffer);
      v.setUint8(0, 0x02);
      v.setUint8(1, 2);
      v.setUint16(2, opts.sourceDotRgb565 & 0xffff, true);
      tlvs.push(t);
    }
    if (opts.chipStyle) {
      const t = new Uint8Array(6);
      const v = new DataView(t.buffer);
      v.setUint8(0, 0x03);
      v.setUint8(1, 4);
      v.setUint16(2, opts.chipStyle.bgRgb565 & 0xffff, true);
      v.setUint16(4, opts.chipStyle.fgRgb565 & 0xffff, true);
      tlvs.push(t);
    }
    if (opts.statusBar) {
      const t = new Uint8Array(6);
      const v = new DataView(t.buffer);
      v.setUint8(0, 0x04);
      v.setUint8(1, 4);
      v.setUint16(2, opts.statusBar.barRgb565 & 0xffff, true);
      v.setUint8(4, (opts.statusBar.effect ?? 0) & 0xff);
      v.setUint8(5, (opts.statusBar.param ?? 0) & 0xff);
      tlvs.push(t);
    }
    if (opts.statusText) {
      const t = new Uint8Array(6);
      const v = new DataView(t.buffer);
      v.setUint8(0, 0x05);
      v.setUint8(1, 4);
      v.setUint16(2, opts.statusText.topRgb565 & 0xffff, true);
      v.setUint16(4, opts.statusText.bottomRgb565 & 0xffff, true);
      tlvs.push(t);
    }
    if (opts.customTitle) {
      const titleBytes = sanitizeUtf8BmpBytes(opts.customTitle, 24);
      if (titleBytes.length > 0 && titleBytes.some((b) => b !== 0x20)) {
        const t = new Uint8Array(2 + titleBytes.length);
        t[0] = 0x07;
        t[1] = titleBytes.length;
        t.set(titleBytes, 2);
        tlvs.push(t);
      }
    }
    if (opts.customChips && opts.customChips.length > 0) {
      const encodedChips: Uint8Array[] = [];
      for (const chip of opts.customChips.slice(0, 3)) {
        const textBytes = sanitizeUtf8BmpBytes(chip.text, 28);
        if (textBytes.length === 0 || !textBytes.some((b) => b !== 0x20)) continue;
        const item = new Uint8Array(8 + textBytes.length);
        const iv = new DataView(item.buffer);
        iv.setUint8(0, Math.min(2, Math.max(0, chip.iconKind)));
        iv.setUint16(1, chip.bgRgb565 & 0xffff, true);
        iv.setUint16(3, chip.fgRgb565 & 0xffff, true);
        iv.setUint16(5, chip.accentRgb565 & 0xffff, true);
        iv.setUint8(7, textBytes.length);
        item.set(textBytes, 8);
        encodedChips.push(item);
      }
      if (encodedChips.length > 0) {
        const bodyLen = 1 + encodedChips.reduce((acc, c) => acc + c.length, 0);
        if (bodyLen <= 200) {
          const t = new Uint8Array(2 + bodyLen);
          t[0] = 0x08;
          t[1] = bodyLen;
          t[2] = encodedChips.length;
          let pos = 3;
          for (const item of encodedChips) {
            t.set(item, pos);
            pos += item.length;
          }
          tlvs.push(t);
        }
      }
    }
  }

  const tlvLen = tlvs.reduce((acc, item) => acc + item.length, 0);
  const headerAndActionsLen = 22 + opts.actionIds.length * 4;
  const buf = new Uint8Array(headerAndActionsLen + tlvLen);
  const view = new DataView(buf.buffer);

  view.setUint32(0, opts.sourceEpoch >>> 0, true);
  view.setUint32(4, opts.statusInstanceId >>> 0, true);
  view.setUint32(8, opts.agentInstanceId >>> 0, true);
  view.setUint32(12, (opts.elapsedSec ?? 0) >>> 0, true);
  view.setUint16(16, opts.leaseMs & 0xffff, true);
  view.setUint8(18, opts.stateId & 0xff);
  view.setUint8(19, (opts.confidence ?? 100) & 0xff);
  view.setUint8(20, (opts.faceRepeat ?? 0) & 0xff);
  view.setUint8(21, opts.actionIds.length & 0xff);

  opts.actionIds.forEach((id, i) => {
    view.setUint32(22 + i * 4, id >>> 0, true);
  });

  let offset = headerAndActionsLen;
  for (const tlv of tlvs) {
    buf.set(tlv, offset);
    offset += tlv.length;
  }

  return buf;
}

/** 0x61 STATUS_CLEAR（12 B）：epoch:u32, status_instance_id:u32, reason:u8, 0, 0, 0 */
export function buildStatusClearPayload(
  epoch = 1,
  statusInstanceId = 0,
  reason = 0,
): Uint8Array {
  const buf = new Uint8Array(12);
  const view = new DataView(buf.buffer);
  view.setUint32(0, epoch >>> 0, true);
  view.setUint32(4, statusInstanceId >>> 0, true);
  view.setUint8(8, reason & 0xff);
  return buf;
}

export const PERSIST_TAG_COUNT = 2;
export const PERSIST_TAG_TEXT_MAX = 40;
export const PERSIST_TAG_ID_START = 14; // 14 = 持久槽 1, 15 = 持久槽 2

export interface PersistTagSlotData {
  slotIndex: 0 | 1;
  tagId: 14 | 15;
  enabled: boolean;
  bgRgb565: number;
  fgRgb565: number;
  bgHex: string;
  fgHex: string;
  text: string;
}

export interface PersistTagsData {
  schema: number;
  storageStatus: number;
  generation: number;
  offlineLocalMask: number; // bit 0=日期(1), bit 1=星期(2), bit 2=农历(3)
  slots: [PersistTagSlotData, PersistTagSlotData];
}

/** 过滤为固件允许的可打印 ASCII（0x20..0x7E），最多 40 字节 */
export function sanitizePersistTagAscii(input: string): string {
  let out = '';
  for (let i = 0; i < input.length && out.length < PERSIST_TAG_TEXT_MAX; i++) {
    const code = input.charCodeAt(i);
    if (code >= 0x20 && code <= 0x7e) {
      out += input[i];
    }
  }
  return out;
}

/** 0x5C GET_PERSIST_TAGS（102 B，支持 UTF-8） */
export function parseGetPersistTagsResponse(data: Uint8Array): PersistTagsData {
  if (data.length < 102) {
    throw new Error(`GET_PERSIST_TAGS 响应长度不足：${data.length} B（期望 102 B）`);
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const decoder = new TextDecoder('utf-8');
  const slots: PersistTagSlotData[] = [];

  for (let i = 0; i < PERSIST_TAG_COUNT; i++) {
    const base = 8 + i * 47;
    const enabled = view.getUint8(base) !== 0;
    const bgRgb565 = view.getUint16(base + 1, true);
    const fgRgb565 = view.getUint16(base + 3, true);
    const textLen = Math.min(PERSIST_TAG_TEXT_MAX, view.getUint8(base + 5));
    const text =
      textLen > 0 ? decoder.decode(data.subarray(base + 6, base + 6 + textLen)) : '';
    slots.push({
      slotIndex: i as 0 | 1,
      tagId: (PERSIST_TAG_ID_START + i) as 14 | 15,
      enabled,
      bgRgb565,
      fgRgb565,
      bgHex: rgb565ToHex(bgRgb565),
      fgHex: rgb565ToHex(fgRgb565),
      text,
    });
  }

  return {
    schema: view.getUint8(0),
    storageStatus: view.getUint8(1),
    generation: view.getUint32(2, true),
    offlineLocalMask: view.getUint8(6) & 0x07,
    slots: [slots[0], slots[1]],
  };
}

/** 0x5D SET_PERSIST_TAGS（9 + text_len B，支持合法 BMP UTF-8，上限 40 B） */
export function buildSetPersistTagPayload(params: {
  slotIndex: 0 | 1 | 0xff;
  enabled?: boolean;
  bgRgb565?: number;
  fgRgb565?: number;
  offlineLocalMask?: number; // 0..7，或 0xFF 保持不变
  text?: string;
}): Uint8Array {
  const textBytes =
    params.slotIndex === 0xff
      ? new Uint8Array(0)
      : sanitizeUtf8BmpBytes(params.text ?? '', PERSIST_TAG_TEXT_MAX);
  const buf = new Uint8Array(9 + textBytes.length);
  const view = new DataView(buf.buffer);
  view.setUint8(0, 1); // wire schema 1
  view.setUint8(1, params.slotIndex & 0xff);
  view.setUint8(2, params.enabled ? 1 : 0);
  view.setUint16(3, (params.bgRgb565 ?? 0x42cc) & 0xffff, true);
  view.setUint16(5, (params.fgRgb565 ?? 0xffff) & 0xffff, true);
  view.setUint8(
    7,
    params.offlineLocalMask === undefined ? 0xff : params.offlineLocalMask & 0xff,
  );
  view.setUint8(8, textBytes.length & 0xff);
  if (textBytes.length > 0) {
    buf.set(textBytes, 9);
  }
  return buf;
}

/** 0x5E GET_FONT_CHARSET 单页响应 */
export interface FontCharsetPage {
  fontId: number;
  fontHeight: number;
  /** bit 0: hasFullAscii (0x20..=0x7E); bit 1: codepoints 仅列出非 ASCII (>= 0x80) */
  flags: number;
  totalCount: number;
  nextIndex: number;
  codepoints: number[];
}

export interface DeviceFontCharsetEntry {
  fontId: number;
  fontHeight: number;
  hasFullAscii: boolean;
  /** 所有支持的非 ASCII 字符集合（按固件码点顺序） */
  extraChars: string[];
}

export interface DeviceFontCharsetInfo {
  supported: boolean;
  /** font_id = 0 (g_nv_label18)：主页底部标签 + Agent 右侧胶囊 */
  labelFont: DeviceFontCharsetEntry | null;
  /** font_id = 1 (g_nv_status32)：Agent 左下角主状态标题 */
  statusFont: DeviceFontCharsetEntry | null;
}

/** 0x5E GET_FONT_CHARSET 请求（3 B）：[font_id:u8, start_index:u16 LE] */
export function buildGetFontCharsetPayload(
  fontId: 0 | 1,
  startIndex = 0,
): Uint8Array {
  const buf = new Uint8Array(3);
  const view = new DataView(buf.buffer);
  view.setUint8(0, fontId & 0xff);
  view.setUint16(1, startIndex & 0xffff, true);
  return buf;
}

/** 0x5E GET_FONT_CHARSET 响应（8 + 2*returned_count B） */
export function parseFontCharsetResponse(data: Uint8Array): FontCharsetPage {
  if (data.length < 8) {
    throw new Error(`GET_FONT_CHARSET 响应过短：${data.length} B（期望 >= 8 B）`);
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const fontId = view.getUint8(0);
  const fontHeight = view.getUint8(1);
  const flags = view.getUint8(2);
  const returned = view.getUint8(3);
  const totalCount = view.getUint16(4, true);
  const nextIndex = view.getUint16(6, true);
  if (data.length < 8 + returned * 2) {
    throw new Error(
      `GET_FONT_CHARSET 码点截断：声明 ${returned} 项，实际 ${data.length - 8} B`,
    );
  }
  const codepoints: number[] = [];
  for (let i = 0; i < returned; i++) {
    codepoints.push(view.getUint16(8 + i * 2, true));
  }
  return {
    fontId,
    fontHeight,
    flags,
    totalCount,
    nextIndex,
    codepoints,
  };
}

export interface BuzzerStepInput {
  /** 起始频率 Hz（0 表示静音休止符，有效发声 20..20000） */
  startHz: number;
  /** 结束频率 Hz（与 startHz 不同时呈线性扫频） */
  endHz: number;
  /** PWM 占空比千分比（0..500，常用 200..500） */
  dutyPermille: number;
  /** 单步持续毫秒数（10..5000） */
  durationMs: number;
}

export interface BuzzerPreset {
  id: string;
  name: string;
  repeat: number;
  steps: BuzzerStepInput[];
}

export const BUZZER_PRESETS: readonly BuzzerPreset[] = [
  {
    id: 'boot',
    name: '开机提示音',
    repeat: 1,
    steps: [
      { startHz: 880, endHz: 880, dutyPermille: 300, durationMs: 70 },
      { startHz: 0, endHz: 0, dutyPermille: 0, durationMs: 25 },
      { startHz: 1320, endHz: 1320, dutyPermille: 320, durationMs: 95 },
    ],
  },
  {
    id: 'done',
    name: '任务完成',
    repeat: 1,
    steps: [
      { startHz: 1046, endHz: 1046, dutyPermille: 280, durationMs: 75 },
      { startHz: 1318, endHz: 1318, dutyPermille: 300, durationMs: 75 },
      { startHz: 1568, endHz: 1568, dutyPermille: 320, durationMs: 140 },
    ],
  },
  {
    id: 'alert',
    name: '告警双响',
    repeat: 2,
    steps: [
      { startHz: 2200, endHz: 1600, dutyPermille: 420, durationMs: 110 },
      { startHz: 0, endHz: 0, dutyPermille: 0, durationMs: 70 },
    ],
  },
  {
    id: 'bubble',
    name: '气泡上升',
    repeat: 1,
    steps: [
      { startHz: 420, endHz: 1280, dutyPermille: 320, durationMs: 120 },
    ],
  },
  {
    id: 'coin',
    name: '像素金币',
    repeat: 1,
    steps: [
      { startHz: 988, endHz: 988, dutyPermille: 300, durationMs: 75 },
      { startHz: 1319, endHz: 1319, dutyPermille: 320, durationMs: 220 },
    ],
  },
  {
    id: 'error',
    name: '错误低音',
    repeat: 1,
    steps: [
      { startHz: 440, endHz: 260, dutyPermille: 360, durationMs: 180 },
      { startHz: 0, endHz: 0, dutyPermille: 0, durationMs: 40 },
      { startHz: 260, endHz: 180, dutyPermille: 360, durationMs: 220 },
    ],
  },
];

/** 0x57 BUZZER_PLAY（2 + 8 * count B；count=0 立即静音） */
export function buildBuzzerPlayPayload(
  repeat: number,
  steps: BuzzerStepInput[],
): Uint8Array {
  const clampedRepeat = Math.max(1, Math.min(5, Math.round(repeat)));
  const clampedSteps = steps.slice(0, 16);
  const buf = new Uint8Array(2 + clampedSteps.length * 8);
  const view = new DataView(buf.buffer);
  view.setUint8(0, clampedRepeat);
  view.setUint8(1, clampedSteps.length);
  clampedSteps.forEach((step, idx) => {
    const base = 2 + idx * 8;
    const startHz =
      step.startHz <= 0 ? 0 : Math.max(20, Math.min(20000, Math.round(step.startHz)));
    const endHz =
      step.endHz <= 0 ? 0 : Math.max(20, Math.min(20000, Math.round(step.endHz)));
    const duty =
      startHz === 0 && endHz === 0
        ? 0
        : Math.max(0, Math.min(500, Math.round(step.dutyPermille)));
    const durationMs = Math.max(1, Math.min(15000, Math.round(step.durationMs)));
    view.setUint16(base, startHz, true);
    view.setUint16(base + 2, endHz, true);
    view.setUint16(base + 4, duty, true);
    view.setUint16(base + 6, durationMs, true);
  });
  return buf;
}
