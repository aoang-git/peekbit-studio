/**
 * 协议核心载荷编解码器（严格小端 LE）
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
  const label = new TextDecoder('ascii').decode(labelBytes);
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

/**
 * 0x30 SET_TIME：8 字节 [year-2000, month, day, hour, min, sec, weekday(1..7), 0]
 */
export function buildSetTimePayload(date: Date = new Date()): Uint8Array {
  const year = Math.max(0, Math.min(99, date.getFullYear() - 2000));
  const weekday = date.getDay() === 0 ? 7 : date.getDay();
  return new Uint8Array([
    year,
    date.getMonth() + 1,
    date.getDate(),
    date.getHours(),
    date.getMinutes(),
    date.getSeconds(),
    weekday,
    0,
  ]);
}

/**
 * 0x32 SET_HOME：skin(u8) + count(u8) + tags[count]
 */
export function buildSetHomePayload(skin: number, tags: number[]): Uint8Array {
  const buf = new Uint8Array(2 + tags.length);
  buf[0] = skin & 0xff;
  buf[1] = tags.length & 0xff;
  tags.forEach((tag, idx) => {
    buf[2 + idx] = tag & 0xff;
  });
  return buf;
}

/**
 * 0x33 SET_TAG：tag_id(u8) + type(u8) + ttl_s(u16 LE) + text_ascii
 */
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

/**
 * 0x36 SET_CLOCK_ANIM：anim_id(u8) + duration_ms(u16 LE) + flags(u8)
 */
export function buildSetClockAnimPayload(
  animId: number,
  durationMs: number,
  flags = 0,
): Uint8Array {
  const buf = new Uint8Array(4);
  const view = new DataView(buf.buffer);
  view.setUint8(0, animId & 0xff);
  view.setUint16(1, durationMs & 0xffff, true);
  view.setUint8(3, flags & 0xff);
  return buf;
}

/**
 * 0x44 PLAYLIST_SET：mode(u8) + count(u8) + wire_ids[count](u32 LE)
 */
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

/**
 * 0x51 SET_CLOCK_STYLE：schema(u8=1) + card_enabled(u8) + card_bg_rgb565(u16 LE)
 */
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

/**
 * 0x55 SET_BRIGHTNESS：schema(u8=1) + day_pct(u8) + night_enabled(u8) + night_pct(u8) + start_min(u16 LE) + end_min(u16 LE)
 */
export function buildSetBrightnessPayload(params: {
  dayPercent: number;
  nightEnabled: boolean;
  nightPercent: number;
  nightStartMinutes: number;
  nightEndMinutes: number;
}): Uint8Array {
  const buf = new Uint8Array(8);
  const view = new DataView(buf.buffer);
  view.setUint8(0, 1);
  view.setUint8(1, Math.max(1, Math.min(100, Math.round(params.dayPercent))));
  view.setUint8(2, params.nightEnabled ? 1 : 0);
  view.setUint8(3, Math.max(1, Math.min(100, Math.round(params.nightPercent))));
  view.setUint16(4, params.nightStartMinutes & 0xffff, true);
  view.setUint16(6, params.nightEndMinutes & 0xffff, true);
  return buf;
}

/**
 * 0x56 SET_BRIGHTNESS_PREVIEW：level_pct(u8)（仅写 RAM，15s 自动过期）
 */
export function buildSetBrightnessPreviewPayload(percent: number): Uint8Array {
  return new Uint8Array([Math.max(1, Math.min(100, Math.round(percent)))]);
}

/**
 * 0x06 WRITE：offset(u32 LE) + chunk_bytes
 */
export function buildWritePayload(offset: number, chunk: Uint8Array): Uint8Array {
  const buf = new Uint8Array(4 + chunk.length);
  new DataView(buf.buffer).setUint32(0, offset >>> 0, true);
  buf.set(chunk, 4);
  return buf;
}

/**
 * 0x60 STATUS_SET v2（22 B 核心头 + 4*count B 动作 ID + TLV 扩展）
 */
export interface StatusSetV2Options {
  statusCode: number;
  sourceHint?: number;
  elapsedSec?: number;
  epoch: number;
  stateSeq: number;
  agentInstance?: number;
  leaseMs: number;
  mode?: number;
  confidence?: number;
  flags?: number;
  actionIds: number[];
  sourceLabel?: string;
  sourceDotRgb565?: number;
  chipStyle?: { bgRgb565: number; fgRgb565: number };
  statusBar?: { barRgb565: number; effect?: number; param?: number };
  statusText?: { topRgb565: number; bottomRgb565: number };
}

export function buildStatusSetV2Payload(opts: StatusSetV2Options): Uint8Array {
  const tlvs: Uint8Array[] = [];

  if (opts.sourceLabel) {
    const labelBytes = new TextEncoder().encode(opts.sourceLabel).slice(0, 16);
    const t = new Uint8Array(2 + labelBytes.length);
    t[0] = 0x01;
    t[1] = labelBytes.length;
    t.set(labelBytes, 2);
    tlvs.push(t);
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

  const tlvLen = tlvs.reduce((acc, item) => acc + item.length, 0);
  const headerAndActionsLen = 22 + opts.actionIds.length * 4;
  const buf = new Uint8Array(headerAndActionsLen + tlvLen);
  const view = new DataView(buf.buffer);

  view.setUint8(0, opts.statusCode & 0xff);
  view.setUint8(1, (opts.sourceHint ?? 0) & 0xff);
  view.setUint16(2, (opts.elapsedSec ?? 0) & 0xffff, true);
  view.setUint32(4, opts.epoch >>> 0, true);
  view.setUint32(8, opts.stateSeq >>> 0, true);
  view.setUint32(12, (opts.agentInstance ?? 0) >>> 0, true);
  view.setUint16(16, opts.leaseMs & 0xffff, true);
  view.setUint8(18, (opts.mode ?? 1) & 0xff);
  view.setUint8(19, (opts.confidence ?? 100) & 0xff);
  view.setUint8(20, (opts.flags ?? 0) & 0xff);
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
