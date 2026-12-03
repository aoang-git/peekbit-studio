import { cobsDecode, cobsEncode } from './cobs';
import { crc32c } from './crc32c';

/**
 * UFW1 帧魔数："UFW1"
 */
export const UFW1_MAGIC = new Uint8Array([0x55, 0x46, 0x57, 0x31]);
export const UFW1_HEADER_BYTES = 9; // magic(4) + cmd(1) + seq(2) + length(2)
export const UFW1_CRC_BYTES = 4;
export const UFW1_MAX_PAYLOAD = 260;

export const UFW1_CMD = {
  // 第一层：Bootloader 与 UFS2 升级
  HELLO: 0x01,
  INFO: 0x02,
  TAKEOVER: 0x03,
  ENTER_BOOT: 0x04,
  BEGIN: 0x05,
  WRITE: 0x06,
  COMMIT: 0x07,
  ABORT: 0x08,
  RUN_APP: 0x09,
  STARTUP_DIAG: 0x0a,
  UFS2_INFO: 0x0b,

  // 第一层：应用基础查询与校时
  GET_CAPS: 0x20,
  GET_STATUS: 0x21,
  PERSISTENCE_CRC: 0x22,
  GET_DIAG: 0x23,
  PING: 0x25,
  GET_DISPLAY_STATS: 0x26,
  SET_TIME: 0x30,

  // 第二层：App 0x01 时钟与外观
  SET_HOME: 0x32,
  SET_TAG: 0x33,
  GET_UI_CAPS: 0x34,
  GET_CLOCK_ANIM_CAPS: 0x35,
  SET_CLOCK_ANIM: 0x36,
  GET_DEVICE_SETTINGS: 0x37,
  SET_DEVICE_SETTINGS: 0x38,
  GET_MINUTE_FACE_PLAN: 0x39,
  SET_MINUTE_FACE_PLAN: 0x3a,
  GET_CLOCK_COLOR_PROFILE: 0x3b,
  SET_CLOCK_COLOR_PROFILE: 0x3c,

  // 表情与 Agent 状态
  GET_FACE_CAPS: 0x40,
  GET_FACE_CATALOG: 0x41,
  GET_PLAYBACK: 0x42,
  FACE_PLAY: 0x43,
  PLAYLIST_SET: 0x44,
  SET_APPEARANCE: 0x4a,

  // 卡片样式、标签配色、亮度、蜂鸣器与 Domain 1
  GET_CLOCK_STYLE: 0x50,
  SET_CLOCK_STYLE: 0x51,
  GET_TAG_COLOR_PROFILE: 0x52,
  SET_TAG_COLOR_PROFILE: 0x53,
  GET_BRIGHTNESS: 0x54,
  SET_BRIGHTNESS: 0x55,
  SET_BRIGHTNESS_PREVIEW: 0x56,
  BUZZER_PLAY: 0x57,
  GET_FACE_EXT: 0x58,
  SET_FACE_EXT: 0x59,
  FACTORY_RESET: 0x5a,
  GET_PERSIST_TAGS: 0x5c,
  SET_PERSIST_TAGS: 0x5d,
  GET_FONT_CHARSET: 0x5e,

  // Agent Group v2
  STATUS_SET: 0x60,
  STATUS_CLEAR: 0x61,

  // 资源包读写（SGPK v3 / SFNT v2）
  RESOURCE_INFO: 0x70,
  RESOURCE_BEGIN: 0x71,
  RESOURCE_WRITE: 0x72,
  RESOURCE_COMMIT: 0x73,
  RESOURCE_ABORT: 0x74,
  RESOURCE_READ: 0x75,
  RESOURCE_CLEAR: 0x76,
  RESOURCE_PENDING: 0x77,
} as const;

export const UFW1_STATUS = {
  OK: 0,
  INVALID_PARAM_OR_SEQ: 1,
  BUSY: 2,
  STORAGE_ERROR: 3,
  SESSION_INVALID: 4,
  UNSUPPORTED: 5,
} as const;

export interface Ufw1Frame {
  cmd: number;
  seq: number;
  payload: Uint8Array;
}

export interface Ufw1ResponseFrame {
  cmd: number;
  requestCmd: number;
  seq: number;
  status: number;
  data: Uint8Array;
}

export function encodeUfw1RawFrame(
  cmd: number,
  seq: number,
  payload: Uint8Array = new Uint8Array(0),
): Uint8Array {
  if (payload.length > UFW1_MAX_PAYLOAD) {
    throw new Error(
      `UFW1 载荷超长：${payload.length} B，超过上限 ${UFW1_MAX_PAYLOAD} B`,
    );
  }
  const totalLen = UFW1_HEADER_BYTES + payload.length + UFW1_CRC_BYTES;
  const buf = new Uint8Array(totalLen);
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);

  buf.set(UFW1_MAGIC, 0);
  view.setUint8(4, cmd & 0xff);
  view.setUint16(5, seq & 0xffff, true);
  view.setUint16(7, payload.length, true);
  if (payload.length > 0) {
    buf.set(payload, UFW1_HEADER_BYTES);
  }

  const checksum = crc32c(buf, 0, UFW1_HEADER_BYTES + payload.length);
  view.setUint32(UFW1_HEADER_BYTES + payload.length, checksum, true);
  return buf;
}

export function decodeUfw1RawFrame(raw: Uint8Array): Ufw1Frame {
  if (raw.length < UFW1_HEADER_BYTES + UFW1_CRC_BYTES) {
    throw new Error(`UFW1 帧过短：仅 ${raw.length} B`);
  }
  for (let i = 0; i < 4; i++) {
    if (raw[i] !== UFW1_MAGIC[i]) {
      throw new Error('UFW1 帧魔数不匹配');
    }
  }
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  const cmd = view.getUint8(4);
  const seq = view.getUint16(5, true);
  const length = view.getUint16(7, true);
  const expectedTotal = UFW1_HEADER_BYTES + length + UFW1_CRC_BYTES;
  if (raw.length !== expectedTotal) {
    throw new Error(
      `UFW1 帧长度不一致：声明 ${expectedTotal} B，实际 ${raw.length} B`,
    );
  }
  const expectedCrc = view.getUint32(UFW1_HEADER_BYTES + length, true);
  const actualCrc = crc32c(raw, 0, UFW1_HEADER_BYTES + length);
  if (expectedCrc !== actualCrc) {
    throw new Error(
      `UFW1 CRC32C 校验失败：期望 0x${expectedCrc.toString(16)}，实际 0x${actualCrc.toString(16)}`,
    );
  }
  const payload = raw.slice(UFW1_HEADER_BYTES, UFW1_HEADER_BYTES + length);
  return { cmd, seq, payload };
}

/**
 * 编码为线缆 COBS 帧（末尾追加 0x00 定界符）。
 * 发送到串口时，传输层还会前置一个 0x00 以清理陈旧残帧。
 */
export function encodeUfw1WireFrame(
  cmd: number,
  seq: number,
  payload: Uint8Array = new Uint8Array(0),
): Uint8Array {
  const raw = encodeUfw1RawFrame(cmd, seq, payload);
  const encoded = cobsEncode(raw);
  const wire = new Uint8Array(encoded.length + 1);
  wire.set(encoded, 0);
  wire[encoded.length] = 0x00;
  return wire;
}

export function decodeUfw1WireFrame(wire: Uint8Array): Ufw1Frame {
  let end = wire.length;
  while (end > 0 && wire[end - 1] === 0x00) {
    end--;
  }
  let start = 0;
  while (start < end && wire[start] === 0x00) {
    start++;
  }
  const raw = cobsDecode(wire.subarray(start, end));
  return decodeUfw1RawFrame(raw);
}

export function parseUfw1Response(frame: Ufw1Frame): Ufw1ResponseFrame {
  if ((frame.cmd & 0x80) === 0) {
    throw new Error(`收到非响应帧命令字: 0x${frame.cmd.toString(16)}`);
  }
  if (frame.payload.length < 1) {
    throw new Error('UFW1 响应帧缺少状态字节');
  }
  return {
    cmd: frame.cmd,
    requestCmd: frame.cmd & 0x7f,
    seq: frame.seq,
    status: frame.payload[0],
    data: frame.payload.subarray(1),
  };
}

export function formatStatusError(status: number, data?: Uint8Array): string {
  switch (status) {
    case UFW1_STATUS.OK:
      return '成功';
    case UFW1_STATUS.INVALID_PARAM_OR_SEQ: {
      if (data && data.length >= 4 && data[0] === 1 && data[1] === 1) {
        const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
        const detail = view.getUint16(2, true);
        return `参数或业务校验失败（detail=${detail}）`;
      }
      return '参数或帧序号错误';
    }
    case UFW1_STATUS.BUSY:
      return '设备正忙，请稍后重试';
    case UFW1_STATUS.STORAGE_ERROR:
      return '设备 Flash 存储读写失败';
    case UFW1_STATUS.SESSION_INVALID:
      return '设备会话已失效，请重新连接';
    case UFW1_STATUS.UNSUPPORTED:
      return '当前固件不支持该功能';
    default:
      return `未知设备错误（status=${status}）`;
  }
}
