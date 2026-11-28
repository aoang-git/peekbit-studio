import { crc32c } from './crc32c';

export const RESOURCE_KIND_SGPK = 1;
export const RESOURCE_KIND_SFNT = 2;

export const SFNT_SCHEMA = 2;
export const SFNT_GLYPH_COUNT = 10; // '0'..'9'
export const SFNT_GLYPH_WIDTH = 52;
export const SFNT_GLYPH_HEIGHT = 82;
export const SFNT_ROW_BYTES = Math.ceil(SFNT_GLYPH_WIDTH / 8); // 7 B
export const SFNT_GLYPH_BYTES = SFNT_ROW_BYTES * SFNT_GLYPH_HEIGHT; // 574 B
export const SFNT_TOTAL_BYTES = SFNT_GLYPH_BYTES * SFNT_GLYPH_COUNT; // 5,740 B
export const RESOURCE_MAX_CHUNK_BYTES = 248;

export interface FontSlotStatus {
  slot: 0 | 1;
  available: boolean;
  incompatible: boolean;
  generation: number;
  crc32c: number;
}

export interface FontResourceInfo {
  schema: number;
  slotCount: number;
  fontBytes: number;
  chunkMax: number;
  uploading: boolean;
  slots: [FontSlotStatus, FontSlotStatus];
}

export interface FontReadChunk {
  schema: number;
  slot: 0 | 1;
  offset: number;
  count: number;
  data: Uint8Array;
}

/**
 * 将 10 个 52×82 像素（每个像素 0/1）编码为 SFNT v2 固定 5,740 B（row-major, 1bpp MSB-first）
 */
export function encodeSfntV2(glyphPixels: Uint8Array[]): Uint8Array {
  if (glyphPixels.length !== SFNT_GLYPH_COUNT) {
    throw new Error(`SFNT v2 需要 10 个字形（0-9），当前为 ${glyphPixels.length}`);
  }
  const out = new Uint8Array(SFNT_TOTAL_BYTES);
  const expectedPixels = SFNT_GLYPH_WIDTH * SFNT_GLYPH_HEIGHT;

  for (let g = 0; g < SFNT_GLYPH_COUNT; g++) {
    const pixels = glyphPixels[g];
    if (pixels.length !== expectedPixels) {
      throw new Error(
        `字形 ${g} 像素数不正确：期望 ${expectedPixels}，实际 ${pixels.length}`,
      );
    }
    const glyphBase = g * SFNT_GLYPH_BYTES;
    for (let y = 0; y < SFNT_GLYPH_HEIGHT; y++) {
      const rowOffset = glyphBase + y * SFNT_ROW_BYTES;
      const pyOffset = y * SFNT_GLYPH_WIDTH;
      for (let x = 0; x < SFNT_GLYPH_WIDTH; x++) {
        if (pixels[pyOffset + x]) {
          out[rowOffset + (x >> 3)] |= 0x80 >> (x & 7);
        }
      }
    }
  }
  return out;
}

/**
 * 解码 SFNT v2（5,740 B）中指定数字（0..9）的 52×82 像素数组（每像素 0 或 1）
 */
export function decodeSfntV2Glyph(sfntBytes: Uint8Array, digit: number): Uint8Array {
  if (sfntBytes.length !== SFNT_TOTAL_BYTES) {
    throw new Error(
      `无效的 SFNT v2 长度：期望 ${SFNT_TOTAL_BYTES} B，实际 ${sfntBytes.length} B`,
    );
  }
  if (digit < 0 || digit >= SFNT_GLYPH_COUNT) {
    throw new Error(`无效的数字索引：${digit}`);
  }

  const pixels = new Uint8Array(SFNT_GLYPH_WIDTH * SFNT_GLYPH_HEIGHT);
  const glyphBase = digit * SFNT_GLYPH_BYTES;

  for (let y = 0; y < SFNT_GLYPH_HEIGHT; y++) {
    const rowOffset = glyphBase + y * SFNT_ROW_BYTES;
    const pyOffset = y * SFNT_GLYPH_WIDTH;
    for (let x = 0; x < SFNT_GLYPH_WIDTH; x++) {
      const byte = sfntBytes[rowOffset + (x >> 3)];
      pixels[pyOffset + x] = (byte & (0x80 >> (x & 7))) !== 0 ? 1 : 0;
    }
  }
  return pixels;
}

export function computeSfntCrc32c(sfntBytes: Uint8Array): number {
  if (sfntBytes.length !== SFNT_TOTAL_BYTES) {
    throw new Error(`SFNT v2 长度必须为 ${SFNT_TOTAL_BYTES} B`);
  }
  return crc32c(sfntBytes);
}

/** 0x70 RESOURCE_INFO (kind=2) 请求：1 B */
export function buildFontInfoPayload(): Uint8Array {
  return new Uint8Array([RESOURCE_KIND_SFNT]);
}

/** 0x70 RESOURCE_INFO (kind=2) 响应：28 B */
export function parseFontInfoResponse(data: Uint8Array): FontResourceInfo {
  if (data.length < 28) {
    throw new Error(`SFNT RESOURCE_INFO 响应长度不足：${data.length} B（期望 28 B）`);
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);

  const readSlot = (slot: 0 | 1, offset: number): FontSlotStatus => ({
    slot,
    available: view.getUint8(offset) !== 0,
    incompatible: view.getUint8(offset + 1) !== 0,
    generation: view.getUint32(offset + 2, true),
    crc32c: view.getUint32(offset + 6, true),
  });

  return {
    schema: view.getUint8(0),
    slotCount: view.getUint8(1),
    fontBytes: view.getUint16(2, true),
    chunkMax: view.getUint16(4, true),
    uploading: view.getUint8(6) !== 0,
    slots: [readSlot(0, 8), readSlot(1, 18)],
  };
}

/** 0x71 RESOURCE_BEGIN (kind=2)：9 B = [kind=2, schema=2, slot(0/1), len:u16=5740, crc:u32] */
export function buildFontBeginPayload(slot: 0 | 1, crc: number): Uint8Array {
  const buf = new Uint8Array(9);
  const view = new DataView(buf.buffer);
  view.setUint8(0, RESOURCE_KIND_SFNT);
  view.setUint8(1, SFNT_SCHEMA);
  view.setUint8(2, slot);
  view.setUint16(3, SFNT_TOTAL_BYTES, true);
  view.setUint32(5, crc >>> 0, true);
  return buf;
}

/** 0x72 RESOURCE_WRITE (kind=2)：[kind=2, slot(0/1), offset:u16, chunk[1..248]] */
export function buildFontWritePayload(
  slot: 0 | 1,
  offset: number,
  chunk: Uint8Array,
): Uint8Array {
  if (chunk.length < 1 || chunk.length > RESOURCE_MAX_CHUNK_BYTES) {
    throw new Error(`字库分片长度越界：${chunk.length} B`);
  }
  const buf = new Uint8Array(4 + chunk.length);
  const view = new DataView(buf.buffer);
  view.setUint8(0, RESOURCE_KIND_SFNT);
  view.setUint8(1, slot);
  view.setUint16(2, offset & 0xffff, true);
  buf.set(chunk, 4);
  return buf;
}

/** 0x73 RESOURCE_COMMIT (kind=2) / 0x74 RESOURCE_ABORT (kind=2) */
export function buildFontKindOnlyPayload(): Uint8Array {
  return new Uint8Array([RESOURCE_KIND_SFNT]);
}

/** 0x75 RESOURCE_READ (kind=2)：5 B = [kind=2, slot(0/1), offset:u16, count:u8] */
export function buildFontReadPayload(
  slot: 0 | 1,
  offset: number,
  count: number,
): Uint8Array {
  const buf = new Uint8Array(5);
  const view = new DataView(buf.buffer);
  view.setUint8(0, RESOURCE_KIND_SFNT);
  view.setUint8(1, slot);
  view.setUint16(2, offset & 0xffff, true);
  view.setUint8(4, Math.max(1, Math.min(RESOURCE_MAX_CHUNK_BYTES, count)));
  return buf;
}

/** 0x75 RESOURCE_READ (kind=2) 响应：[schema=2, slot, offset:u16, count:u8, data[count]] */
export function parseFontReadResponse(data: Uint8Array): FontReadChunk {
  if (data.length < 5) {
    throw new Error(`SFNT RESOURCE_READ 响应过短：${data.length} B`);
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const schema = view.getUint8(0);
  const slot = (view.getUint8(1) ? 1 : 0) as 0 | 1;
  const offset = view.getUint16(2, true);
  const count = view.getUint8(4);
  if (data.length < 5 + count) {
    throw new Error(
      `SFNT RESOURCE_READ 数据截断：声明 ${count} B，实际 ${data.length - 5} B`,
    );
  }
  return {
    schema,
    slot,
    offset,
    count,
    data: data.slice(5, 5 + count),
  };
}

/** 0x76 RESOURCE_CLEAR (kind=2)：2 B = [kind=2, slot(0/1)] */
export function buildFontClearPayload(slot: 0 | 1): Uint8Array {
  return new Uint8Array([RESOURCE_KIND_SFNT, slot]);
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}
