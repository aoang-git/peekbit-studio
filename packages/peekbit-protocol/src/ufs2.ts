import type { BoardManifest } from './boards/types';

export const UFS2_MAGIC = 'UFS2';
export const UFS2_MANIFEST_BYTES = 144;
export const UFS2_CIPHER_BLOCK_BYTES = 1024;
export const UFS2_AUTH_TAG_BYTES = 16;
export const UFS2_RECORD_BYTES = UFS2_CIPHER_BLOCK_BYTES + UFS2_AUTH_TAG_BYTES; // 1040 B
export const UFS2_MAX_WRITE_CHUNK = 256;

export interface Ufs2Manifest {
  magic: string;
  series: number;
  hardware: number;
  layout: number;
  securityVer: number;
  buildVer: number;
  minBootVer: number;
  imageLen: number;
  keyId: number;
  nonce: Uint8Array;
  imageSha256: Uint8Array;
  declaredImageLimit: number;
  signature: Uint8Array;
}

export interface Ufs2Package {
  manifest: Ufs2Manifest;
  manifestBytes: Uint8Array;
  bodyBytes: Uint8Array;
  totalBytes: number;
}

export interface Ufs2WriteChunk {
  offset: number;
  data: Uint8Array;
}

export interface Ufs2ValidationResult {
  valid: boolean;
  warnings: string[];
  errors: string[];
}

export function parseUfs2Package(raw: Uint8Array): Ufs2Package {
  if (raw.length < UFS2_MANIFEST_BYTES) {
    throw new Error(
      `无效的 .ufs2 文件：长度仅 ${raw.length} B，小于清单头 ${UFS2_MANIFEST_BYTES} B`,
    );
  }
  const magic = String.fromCharCode(raw[0], raw[1], raw[2], raw[3]);
  if (magic !== UFS2_MAGIC) {
    throw new Error(`无效的 .ufs2 文件头魔数："${magic}"（仅支持签名 .ufs2 包）`);
  }

  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  const series = view.getUint32(4, true);
  const hardware = view.getUint32(8, true);
  const layout = view.getUint32(12, true);
  const securityVer = view.getUint32(16, true);
  const buildVer = view.getUint32(20, true);
  const minBootVer = view.getUint32(24, true);
  const imageLen = view.getUint32(28, true);
  const keyId = view.getUint32(32, true);
  const nonce = raw.slice(36, 44);
  const imageSha256 = raw.slice(44, 76);
  const declaredImageLimit = view.getUint32(76, true);
  const signature = raw.slice(80, 144);

  const bodyBytes = raw.slice(UFS2_MANIFEST_BYTES);
  if (bodyBytes.length === 0) {
    throw new Error('无效的 .ufs2 文件：缺少加密固件正文');
  }

  // 每条记录为 1..1024 B 密文 + 16 B 认证标签，按 imageLen 推算期望正文长度
  const fullRecords = Math.floor(imageLen / UFS2_CIPHER_BLOCK_BYTES);
  const tailCipher = imageLen % UFS2_CIPHER_BLOCK_BYTES;
  const expectedBodyLen =
    fullRecords * UFS2_RECORD_BYTES +
    (tailCipher > 0 ? tailCipher + UFS2_AUTH_TAG_BYTES : 0);

  if (imageLen === 0 || bodyBytes.length !== expectedBodyLen) {
    throw new Error(
      `无效的 .ufs2 正文长度：期望 ${expectedBodyLen} B（imageLen=${imageLen}），实际 ${bodyBytes.length} B`,
    );
  }

  return {
    manifest: {
      magic,
      series,
      hardware,
      layout,
      securityVer,
      buildVer,
      minBootVer,
      imageLen,
      keyId,
      nonce,
      imageSha256,
      declaredImageLimit,
      signature,
    },
    manifestBytes: raw.slice(0, UFS2_MANIFEST_BYTES),
    bodyBytes,
    totalBytes: raw.length,
  };
}

/**
 * 校验 .ufs2 包与目标板卡的兼容性。
 * - 应用模式（isRescueMode=false）：严格校验容量上限与 declaredImageLimit。
 * - Bootloader 救砖模式（isRescueMode=true）：按 ADR-009 仅提示建议，不强硬拦截，由 Bootloader 硬件验签兜底。
 */
export function validateUfs2ForBoard(
  pkg: Ufs2Package,
  board: BoardManifest | undefined,
  options: { isRescueMode?: boolean; deviceSeries?: number; deviceKeyId?: number } = {},
): Ufs2ValidationResult {
  const warnings: string[] = [];
  const errors: string[] = [];
  const { manifest } = pkg;

  if (board) {
    if (manifest.imageLen > board.bootLayout.maxAppBytes) {
      const msg = `固件体积 ${manifest.imageLen} B 超出 ${board.displayName} 应用区上限 ${board.bootLayout.maxAppBytes} B`;
      if (options.isRescueMode) warnings.push(msg);
      else errors.push(msg);
    }

    const limitOk =
      manifest.declaredImageLimit === board.bootLayout.maxAppBytes ||
      (board.bootLayout.declaredImageLimitAllowZero && manifest.declaredImageLimit === 0);
    if (!limitOk) {
      const msg = `固件声明容量上限（${manifest.declaredImageLimit} B）与 ${board.displayName}（${board.bootLayout.maxAppBytes} B）不匹配`;
      if (options.isRescueMode) warnings.push(msg);
      else errors.push(msg);
    }
  } else if (options.isRescueMode) {
    warnings.push('当前处于纯 Bootloader 恢复态，将由设备硬件验签与分区校验兜底安全');
  }

  if (
    options.deviceSeries !== undefined &&
    options.deviceSeries !== 0 &&
    manifest.series !== options.deviceSeries
  ) {
    const msg = `固件系列号（0x${manifest.series.toString(16)}）与设备系列号（0x${options.deviceSeries.toString(16)}）不一致`;
    if (options.isRescueMode) warnings.push(msg);
    else errors.push(msg);
  }

  if (
    options.deviceKeyId !== undefined &&
    options.deviceKeyId !== 0 &&
    manifest.keyId !== options.deviceKeyId
  ) {
    const msg = `固件密钥 ID（${manifest.keyId}）与设备 Bootloader（${options.deviceKeyId}）不一致`;
    if (options.isRescueMode) warnings.push(msg);
    else errors.push(msg);
  }

  return {
    valid: errors.length === 0,
    warnings,
    errors,
  };
}

/**
 * 将 UFS2 密文正文切分为符合 0x06 WRITE 要求的分片：
 * 单片最大 256 B，且严禁跨越 1040 B（1024 B 密文 + 16 B 标签）记录边界。
 */
export function sliceUfs2WriteChunks(
  bodyBytes: Uint8Array,
  maxChunkBytes = UFS2_MAX_WRITE_CHUNK,
): Ufs2WriteChunk[] {
  const chunks: Ufs2WriteChunk[] = [];
  const limit = Math.min(Math.max(1, maxChunkBytes), UFS2_MAX_WRITE_CHUNK);
  let offset = 0;

  while (offset < bodyBytes.length) {
    const offsetInRecord = offset % UFS2_RECORD_BYTES;
    const remainingInRecord = UFS2_RECORD_BYTES - offsetInRecord;
    const remainingTotal = bodyBytes.length - offset;
    const size = Math.min(limit, remainingInRecord, remainingTotal);
    chunks.push({
      offset,
      data: bodyBytes.subarray(offset, offset + size),
    });
    offset += size;
  }

  return chunks;
}
