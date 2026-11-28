import { crc32c } from './crc32c';
import { RESOURCE_KIND_SGPK, RESOURCE_MAX_CHUNK_BYTES } from './sfnt';

export const SGPK_SCHEMA = 3;
export const SGPK_WIDTH = 125;
export const SGPK_HEIGHT = 91;
export const SGPK_ROW_BYTES = 63; // ceil(125 / 2)
export const SGPK_FRAME_RAW_BYTES = SGPK_ROW_BYTES * SGPK_HEIGHT; // 5,733 B
export const SGPK_PALETTE_COLORS = 16;
export const SGPK_PALETTE_BYTES = 32;
export const SGPK_MAX_SLOTS = 32;
export const SGPK_MAX_SLOT_FRAMES = 64;
export const SGPK_MAX_TOTAL_FRAMES = 255;
export const SGPK_MIN_FPS = 1;
export const SGPK_MAX_FPS = 20;
export const SGPK_BODY_MAX_BYTES = 98048; // 96 KiB - 256 B header page
export const SGPK_ENC_RAW = 0;
export const SGPK_ENC_ROW_RLE = 1;
export const SGPK_RLE_HEADER_BYTES = SGPK_HEIGHT * 2; // 182 B

export interface SgpkSlotInput {
  slotIndex: number; // 0..31
  fps: number; // 0 for 1-frame still, 1..20 for multi-frame GIF
  paletteRgb565: Uint16Array; // 16 entries, palette[0] MUST be 0x0000 (black)
  /** Each frame is 125*91 = 11,375 palette indices (0..15) */
  frames: Uint8Array[];
}

export interface SgpkDecodedSlot {
  slotIndex: number;
  fps: number;
  paletteRgb565: Uint16Array;
  frames: Uint8Array[]; // each 125*91 indices (0..15)
  encodedBytes: number;
}

export interface SgpkEncodeResult {
  body: Uint8Array;
  crc32c: number;
  slotCount: number;
  totalFrames: number;
  slotMask: number;
}

export interface MediaResourceInfo {
  schema: number;
  available: boolean;
  uploading: boolean;
  width: number;
  height: number;
  maxSlots: number;
  slotCount: number;
  chunkMax: number;
  totalFrames: number;
  slotMask: number;
  bodyLength: number;
  crc32c: number;
  generation: number;
  bodyMax: number;
}

export interface MediaReadChunk {
  schema: number;
  offset: number;
  count: number;
  data: Uint8Array;
}

/**
 * 将单帧 125×91 索引像素编码为 RAW_4BPP（5,733 B）
 */
export function encodeSgpkFrameRaw(indices: Uint8Array): Uint8Array {
  const out = new Uint8Array(SGPK_FRAME_RAW_BYTES);
  for (let y = 0; y < SGPK_HEIGHT; y++) {
    const rowSrc = y * SGPK_WIDTH;
    const rowDst = y * SGPK_ROW_BYTES;
    for (let x = 0; x < SGPK_WIDTH; x += 2) {
      const hi = indices[rowSrc + x] & 0x0f;
      const lo = x + 1 < SGPK_WIDTH ? indices[rowSrc + x + 1] & 0x0f : 0;
      out[rowDst + (x >> 1)] = (hi << 4) | lo;
    }
  }
  return out;
}

/**
 * 将单帧 125×91 索引像素编码为 ROW_RLE_4BPP；若体积 >= 5,733 B 则返回 null（由上层自动回退 RAW）
 */
export function encodeSgpkFrameRowRle(indices: Uint8Array): Uint8Array | null {
  const rowOffsets = new Uint16Array(SGPK_HEIGHT);
  const rleBytes: number[] = [];

  for (let y = 0; y < SGPK_HEIGHT; y++) {
    rowOffsets[y] = rleBytes.length;
    const rowBase = y * SGPK_WIDTH;
    let x = 0;
    while (x < SGPK_WIDTH) {
      const color = indices[rowBase + x] & 0x0f;
      let run = 1;
      while (x + run < SGPK_WIDTH && run < 16 && (indices[rowBase + x + run] & 0x0f) === color) {
        run++;
      }
      rleBytes.push((color << 4) | (run - 1));
      x += run;
    }
    if (SGPK_RLE_HEADER_BYTES + rleBytes.length >= SGPK_FRAME_RAW_BYTES) {
      return null;
    }
  }

  const totalSize = SGPK_RLE_HEADER_BYTES + rleBytes.length;
  const out = new Uint8Array(totalSize);
  const view = new DataView(out.buffer);
  for (let y = 0; y < SGPK_HEIGHT; y++) {
    view.setUint16(y * 2, rowOffsets[y], true);
  }
  out.set(rleBytes, SGPK_RLE_HEADER_BYTES);
  return out;
}

export function decodeSgpkFrameRaw(data: Uint8Array): Uint8Array {
  if (data.length !== SGPK_FRAME_RAW_BYTES) {
    throw new Error(`RAW_4BPP 帧长度不正确：${data.length} B`);
  }
  const out = new Uint8Array(SGPK_WIDTH * SGPK_HEIGHT);
  for (let y = 0; y < SGPK_HEIGHT; y++) {
    const rowSrc = y * SGPK_ROW_BYTES;
    const rowDst = y * SGPK_WIDTH;
    for (let x = 0; x < SGPK_WIDTH; x += 2) {
      const b = data[rowSrc + (x >> 1)];
      out[rowDst + x] = (b >>> 4) & 0x0f;
      if (x + 1 < SGPK_WIDTH) {
        out[rowDst + x + 1] = b & 0x0f;
      }
    }
  }
  return out;
}

export function decodeSgpkFrameRowRle(data: Uint8Array): Uint8Array {
  if (data.length < SGPK_RLE_HEADER_BYTES + SGPK_HEIGHT) {
    throw new Error(`ROW_RLE_4BPP 帧长度过短：${data.length} B`);
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const rleLen = data.length - SGPK_RLE_HEADER_BYTES;
  const out = new Uint8Array(SGPK_WIDTH * SGPK_HEIGHT);

  for (let y = 0; y < SGPK_HEIGHT; y++) {
    const off0 = view.getUint16(y * 2, true);
    const off1 = y + 1 < SGPK_HEIGHT ? view.getUint16((y + 1) * 2, true) : rleLen;
    let x = 0;
    const rowDst = y * SGPK_WIDTH;
    for (let p = off0; p < off1; p++) {
      const cmd = data[SGPK_RLE_HEADER_BYTES + p];
      const color = (cmd >>> 4) & 0x0f;
      const run = (cmd & 0x0f) + 1;
      for (let r = 0; r < run && x < SGPK_WIDTH; r++) {
        out[rowDst + x++] = color;
      }
    }
    if (x !== SGPK_WIDTH) {
      throw new Error(`ROW_RLE_4BPP 第 ${y} 行像素数异常：${x}（期望 ${SGPK_WIDTH}）`);
    }
  }
  return out;
}

/**
 * 编码完整 SGPK v3 正文（严格对齐 apps/nv3007_clock_agent_usb/Src/app_custom_face.c）：
 * [4B mini-header] + [slot_count * 12B slot desc] + [各槽 palette(32B) + frame_desc(8B*n) + frame_data]
 */
export function encodeSgpkV3(slotsInput: SgpkSlotInput[]): SgpkEncodeResult {
  if (slotsInput.length === 0) {
    throw new Error('SGPK v3 不能为空包（清空设备请调用 clearMediaPack）');
  }
  if (slotsInput.length > SGPK_MAX_SLOTS) {
    throw new Error(`SGPK v3 最多支持 ${SGPK_MAX_SLOTS} 个槽位`);
  }

  const sorted = [...slotsInput].sort((a, b) => a.slotIndex - b.slotIndex);
  let totalFrames = 0;
  let slotMask = 0;

  interface PreparedSlot {
    slotIndex: number;
    fps: number;
    palette: Uint16Array;
    encodedFrames: Array<{ enc: number; bytes: Uint8Array }>;
  }

  const prepared: PreparedSlot[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const s = sorted[i];
    if (s.slotIndex < 0 || s.slotIndex >= SGPK_MAX_SLOTS) {
      throw new Error(`槽位号越界：${s.slotIndex}`);
    }
    if (i > 0 && s.slotIndex === sorted[i - 1].slotIndex) {
      throw new Error(`重复槽位号：${s.slotIndex}`);
    }
    if (s.frames.length < 1 || s.frames.length > SGPK_MAX_SLOT_FRAMES) {
      throw new Error(`槽位 #${s.slotIndex + 1} 帧数须为 1..${SGPK_MAX_SLOT_FRAMES}`);
    }
    const fps =
      s.frames.length === 1
        ? 0
        : Math.max(SGPK_MIN_FPS, Math.min(SGPK_MAX_FPS, Math.round(s.fps || 8)));

    const pal = new Uint16Array(SGPK_PALETTE_COLORS);
    pal.set(s.paletteRgb565.subarray(0, SGPK_PALETTE_COLORS));
    pal[0] = 0x0000; // 固件硬性要求索引 0 为纯黑

    const encodedFrames = s.frames.map((frameIndices) => {
      const rle = encodeSgpkFrameRowRle(frameIndices);
      if (rle) {
        return { enc: SGPK_ENC_ROW_RLE, bytes: rle };
      }
      return { enc: SGPK_ENC_RAW, bytes: encodeSgpkFrameRaw(frameIndices) };
    });

    totalFrames += s.frames.length;
    slotMask |= 1 << s.slotIndex;
    prepared.push({ slotIndex: s.slotIndex, fps, palette: pal, encodedFrames });
  }

  if (totalFrames > SGPK_MAX_TOTAL_FRAMES) {
    throw new Error(
      `SGPK v3 总帧数 ${totalFrames} 超出上限 ${SGPK_MAX_TOTAL_FRAMES} 帧`,
    );
  }

  // 计算总长度与偏移
  const dirBytes = 4 + prepared.length * 12;
  let cursor = dirBytes;
  const layout = prepared.map((slot) => {
    const palOff = cursor;
    cursor += SGPK_PALETTE_BYTES;
    const ftOff = cursor;
    cursor += slot.encodedFrames.length * 8;
    const frameOffsets = slot.encodedFrames.map((f) => {
      const off = cursor;
      cursor += f.bytes.length;
      return off;
    });
    return { slot, palOff, ftOff, frameOffsets };
  });

  if (cursor > SGPK_BODY_MAX_BYTES) {
    throw new Error(
      `SGPK v3 正文体积 ${cursor} B 超出设备上限 ${SGPK_BODY_MAX_BYTES} B（约 95.7 KB）`,
    );
  }

  const body = new Uint8Array(cursor);
  const view = new DataView(body.buffer);
  view.setUint8(0, prepared.length);
  view.setUint8(1, 0);
  view.setUint8(2, 0);
  view.setUint8(3, 0);

  layout.forEach((item, idx) => {
    const descBase = 4 + idx * 12;
    view.setUint8(descBase + 0, item.slot.slotIndex);
    view.setUint8(descBase + 1, item.slot.encodedFrames.length);
    view.setUint8(descBase + 2, item.slot.fps);
    view.setUint8(descBase + 3, 0);
    view.setUint32(descBase + 4, item.palOff, true);
    view.setUint32(descBase + 8, item.ftOff, true);

    for (let c = 0; c < SGPK_PALETTE_COLORS; c++) {
      view.setUint16(item.palOff + c * 2, item.slot.palette[c], true);
    }

    item.slot.encodedFrames.forEach((f, fIdx) => {
      const fdBase = item.ftOff + fIdx * 8;
      const dataOff = item.frameOffsets[fIdx];
      view.setUint32(fdBase + 0, dataOff, true);
      view.setUint16(fdBase + 4, f.bytes.length, true);
      view.setUint8(fdBase + 6, f.enc);
      view.setUint8(fdBase + 7, 0);
      body.set(f.bytes, dataOff);
    });
  });

  return {
    body,
    crc32c: crc32c(body),
    slotCount: prepared.length,
    totalFrames,
    slotMask: slotMask >>> 0,
  };
}

/**
 * 解码 SGPK v3 正文，完整还原所有槽位、调色板与帧索引数据
 */
export function decodeSgpkV3(body: Uint8Array): SgpkDecodedSlot[] {
  if (body.length < 4) {
    throw new Error('SGPK v3 正文过短');
  }
  const view = new DataView(body.buffer, body.byteOffset, body.byteLength);
  const slotCount = view.getUint8(0);
  if (slotCount < 1 || slotCount > SGPK_MAX_SLOTS) {
    throw new Error(`SGPK v3 槽数量非法：${slotCount}`);
  }

  const result: SgpkDecodedSlot[] = [];
  for (let i = 0; i < slotCount; i++) {
    const descBase = 4 + i * 12;
    const slotIndex = view.getUint8(descBase + 0);
    const frameCount = view.getUint8(descBase + 1);
    const fps = view.getUint8(descBase + 2);
    const palOff = view.getUint32(descBase + 4, true);
    const ftOff = view.getUint32(descBase + 8, true);

    const paletteRgb565 = new Uint16Array(SGPK_PALETTE_COLORS);
    for (let c = 0; c < SGPK_PALETTE_COLORS; c++) {
      paletteRgb565[c] = view.getUint16(palOff + c * 2, true);
    }

    const frames: Uint8Array[] = [];
    let encodedBytes = SGPK_PALETTE_BYTES + frameCount * 8;
    for (let f = 0; f < frameCount; f++) {
      const fdBase = ftOff + f * 8;
      const dataOff = view.getUint32(fdBase + 0, true);
      const dataSize = view.getUint16(fdBase + 4, true);
      const enc = view.getUint8(fdBase + 6);
      const slice = body.subarray(dataOff, dataOff + dataSize);
      encodedBytes += dataSize;
      frames.push(
        enc === SGPK_ENC_ROW_RLE
          ? decodeSgpkFrameRowRle(slice)
          : decodeSgpkFrameRaw(slice),
      );
    }

    result.push({ slotIndex, fps, paletteRgb565, frames, encodedBytes });
  }
  return result;
}

/** 0x70 RESOURCE_INFO (kind=1) 请求：1 B */
export function buildMediaInfoPayload(): Uint8Array {
  return new Uint8Array([RESOURCE_KIND_SGPK]);
}

/** 0x70 RESOURCE_INFO (kind=1) 响应：32 B */
export function parseMediaInfoResponse(data: Uint8Array): MediaResourceInfo {
  if (data.length < 32) {
    throw new Error(`SGPK RESOURCE_INFO 响应长度不足：${data.length} B（期望 32 B）`);
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return {
    schema: view.getUint8(0),
    available: view.getUint8(1) !== 0,
    uploading: view.getUint8(2) !== 0,
    width: view.getUint8(3),
    height: view.getUint8(4),
    maxSlots: view.getUint8(5),
    slotCount: view.getUint8(6),
    chunkMax: view.getUint8(7),
    totalFrames: view.getUint16(8, true),
    slotMask: view.getUint32(12, true),
    bodyLength: view.getUint32(16, true),
    crc32c: view.getUint32(20, true),
    generation: view.getUint32(24, true),
    bodyMax: view.getUint32(28, true),
  };
}

/** 0x71 RESOURCE_BEGIN (kind=1)：10 B = [kind=1, schema=3, body_len:u32, crc:u32] */
export function buildMediaBeginPayload(bodyLen: number, crc: number): Uint8Array {
  const buf = new Uint8Array(10);
  const view = new DataView(buf.buffer);
  view.setUint8(0, RESOURCE_KIND_SGPK);
  view.setUint8(1, SGPK_SCHEMA);
  view.setUint32(2, bodyLen >>> 0, true);
  view.setUint32(6, crc >>> 0, true);
  return buf;
}

/** 0x72 RESOURCE_WRITE (kind=1)：[kind=1, offset:u32, chunk[1..248]] */
export function buildMediaWritePayload(
  offset: number,
  chunk: Uint8Array,
): Uint8Array {
  if (chunk.length < 1 || chunk.length > RESOURCE_MAX_CHUNK_BYTES) {
    throw new Error(`媒体分片长度越界：${chunk.length} B`);
  }
  const buf = new Uint8Array(5 + chunk.length);
  const view = new DataView(buf.buffer);
  view.setUint8(0, RESOURCE_KIND_SGPK);
  view.setUint32(1, offset >>> 0, true);
  buf.set(chunk, 5);
  return buf;
}

/** 0x73 COMMIT / 0x74 ABORT / 0x76 CLEAR / 0x77 PENDING (kind=1)：1 B */
export function buildMediaKindOnlyPayload(): Uint8Array {
  return new Uint8Array([RESOURCE_KIND_SGPK]);
}

/** 0x75 RESOURCE_READ (kind=1)：6 B = [kind=1, offset:u32, count:u8] */
export function buildMediaReadPayload(offset: number, count: number): Uint8Array {
  const buf = new Uint8Array(6);
  const view = new DataView(buf.buffer);
  view.setUint8(0, RESOURCE_KIND_SGPK);
  view.setUint32(1, offset >>> 0, true);
  view.setUint8(5, Math.max(1, Math.min(RESOURCE_MAX_CHUNK_BYTES, count)));
  return buf;
}

/** 0x75 RESOURCE_READ (kind=1) 响应：[schema=3, offset:u32, count:u8, data[count]] */
export function parseMediaReadResponse(data: Uint8Array): MediaReadChunk {
  if (data.length < 6) {
    throw new Error(`SGPK RESOURCE_READ 响应过短：${data.length} B`);
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const schema = view.getUint8(0);
  const offset = view.getUint32(1, true);
  const count = view.getUint8(5);
  if (data.length < 6 + count) {
    throw new Error(
      `SGPK RESOURCE_READ 数据截断：声明 ${count} B，实际 ${data.length - 6} B`,
    );
  }
  return {
    schema,
    offset,
    count,
    data: data.slice(6, 6 + count),
  };
}
