import {
  SGPK_FRAME_RAW_BYTES,
  SGPK_HEIGHT,
  SGPK_PALETTE_COLORS,
  SGPK_WIDTH,
  encodeSgpkFrameRowRle,
  type SgpkSlotInput,
} from '@peekbit/protocol';
import type { MediaCropAspect } from '@/types/workbench';

export interface DecodedSourceMedia {
  frames: HTMLCanvasElement[];
  totalSourceFrames: number;
  naturalFps: number;
  isGif: boolean;
}

export interface CropFrameOptions {
  cropAspect: MediaCropAspect;
  zoom: number; // 1..4
  panX: number; // viewport-normalized offset
  panY: number; // viewport-normalized offset
  fitMode: 'contain' | 'cover';
  rotateDeg: 0 | 90 | 180 | 270;
  brightnessOffset: number; // -40..40
}

export interface QuantizeSlotOptions extends CropFrameOptions {
  slotIndex: number;
  fps: number;
  maxFrames?: number; // 1..32（抽帧控制写入体积）
  dither: 'none' | 'floyd';
}

export interface QuantizedSlotResult {
  slot: SgpkSlotInput;
  previewUrls: string[];
  estimatedBytes: number;
}

export interface CropViewportRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function getCropViewportRect(cropAspect: MediaCropAspect): CropViewportRect {
  if (cropAspect === 'square') {
    const side = Math.min(SGPK_WIDTH, SGPK_HEIGHT); // 91
    return {
      x: Math.floor((SGPK_WIDTH - side) / 2), // 17
      y: Math.floor((SGPK_HEIGHT - side) / 2), // 0
      w: side,
      h: side,
    };
  }
  return { x: 0, y: 0, w: SGPK_WIDTH, h: SGPK_HEIGHT };
}

export function sampleSourceFrames(
  sourceFrames: HTMLCanvasElement[],
  maxFrames?: number,
): HTMLCanvasElement[] {
  if (sourceFrames.length <= 1) return sourceFrames;
  const limit = Math.max(1, Math.min(32, Math.round(maxFrames ?? sourceFrames.length)));
  if (sourceFrames.length <= limit) return sourceFrames;
  if (limit === 1) return [sourceFrames[0]];
  const sampled: HTMLCanvasElement[] = [];
  const step = sourceFrames.length / limit;
  for (let i = 0; i < limit; i++) {
    const idx = Math.min(sourceFrames.length - 1, Math.floor(i * step));
    sampled.push(sourceFrames[idx]);
  }
  return sampled;
}

/**
 * 将单帧源图按裁剪比例、缩放、平移与旋转绘制到 125×91 黑底画布
 */
export function drawCroppedFrameToSgpkCanvas(
  ctx: CanvasRenderingContext2D,
  src: HTMLCanvasElement,
  opts: CropFrameOptions,
): void {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, SGPK_WIDTH, SGPK_HEIGHT);

  const vp = getCropViewportRect(opts.cropAspect);
  const rotated = opts.rotateDeg === 90 || opts.rotateDeg === 270;
  const sw = rotated ? src.height : src.width;
  const sh = rotated ? src.width : src.height;
  const baseScale =
    opts.fitMode === 'cover'
      ? Math.max(vp.w / sw, vp.h / sh)
      : Math.min(vp.w / sw, vp.h / sh);
  const zoom = Math.max(1, Math.min(4, opts.zoom || 1));
  const scale = baseScale * zoom;
  const dw = src.width * scale;
  const dh = src.height * scale;

  ctx.save();
  ctx.beginPath();
  ctx.rect(vp.x, vp.y, vp.w, vp.h);
  ctx.clip();

  ctx.translate(
    vp.x + vp.w / 2 + (opts.panX || 0) * vp.w,
    vp.y + vp.h / 2 + (opts.panY || 0) * vp.h,
  );
  ctx.rotate((opts.rotateDeg * Math.PI) / 180);
  ctx.drawImage(src, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
}

function rgb888ToRgb565(r: number, g: number, b: number): number {
  return (((r & 0xf8) << 8) | ((g & 0xfc) << 3) | (b >> 3)) & 0xffff;
}

function rgb565ToRgb888(c: number): [number, number, number] {
  const r5 = (c >> 11) & 0x1f;
  const g6 = (c >> 5) & 0x3f;
  const b5 = c & 0x1f;
  return [(r5 << 3) | (r5 >> 2), (g6 << 2) | (g6 >> 4), (b5 << 3) | (b5 >> 2)];
}

/**
 * 从原始字节解码本地图片（PNG/JPG/WebP）或 GIF 动图（Chrome/Edge 原生 ImageDecoder API，零外部依赖）
 */
export async function decodeImageOrGifBytes(
  rawBytes: Uint8Array,
  mimeType: string,
  fileName: string,
  decodeCap = 120,
): Promise<DecodedSourceMedia> {
  const isGif = mimeType === 'image/gif' || /\.gif$/i.test(fileName);
  const arrayBuf = rawBytes.slice().buffer;

  if (isGif && typeof (globalThis as { ImageDecoder?: unknown }).ImageDecoder === 'function') {
    try {
      const ImageDecoderCtor = (
        globalThis as unknown as {
          ImageDecoder: new (init: { data: ArrayBuffer; type: string }) => {
            tracks: { ready: Promise<void>; selectedTrack?: { frameCount: number } };
            decode(opts: { frameIndex: number }): Promise<{
              image: {
                displayWidth: number;
                displayHeight: number;
                duration?: number;
                close(): void;
              };
            }>;
            close(): void;
          };
        }
      ).ImageDecoder;

      const decoder = new ImageDecoderCtor({ data: arrayBuf, type: 'image/gif' });
      await decoder.tracks.ready;
      const total = decoder.tracks.selectedTrack?.frameCount ?? 1;
      const step = total > decodeCap ? total / decodeCap : 1;
      const count = Math.min(total, decodeCap);

      const frames: HTMLCanvasElement[] = [];
      let totalDurationUs = 0;

      for (let i = 0; i < count; i++) {
        const frameIdx = Math.min(total - 1, Math.floor(i * step));
        const res = await decoder.decode({ frameIndex: frameIdx });
        const img = res.image;
        totalDurationUs += img.duration ?? 125000;

        const c = document.createElement('canvas');
        c.width = img.displayWidth;
        c.height = img.displayHeight;
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.drawImage(img as unknown as CanvasImageSource, 0, 0);
        }
        img.close();
        frames.push(c);
      }
      decoder.close();

      const avgSec = totalDurationUs / 1_000_000 / Math.max(1, frames.length);
      const naturalFps = Math.max(1, Math.min(20, Math.round(1 / Math.max(0.05, avgSec))));
      return {
        frames,
        totalSourceFrames: total,
        naturalFps,
        isGif: frames.length > 1,
      };
    } catch {
      // 回退为单帧静图加载
    }
  }

  const blob = new Blob([arrayBuf], { type: mimeType || 'image/png' });
  const bitmap = await createImageBitmap(blob);
  const c = document.createElement('canvas');
  c.width = bitmap.width;
  c.height = bitmap.height;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.drawImage(bitmap, 0, 0);
  }
  bitmap.close();
  return { frames: [c], totalSourceFrames: 1, naturalFps: 0, isGif: false };
}

/**
 * 浏览器原生解码本地图片（PNG/JPG/WebP）或 GIF 动图文件
 */
export async function decodeImageOrGifFile(
  file: File,
  decodeCap = 120,
): Promise<{ decoded: DecodedSourceMedia; rawBytes: Uint8Array; mimeType: string }> {
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  const mimeType = file.type || (/\.gif$/i.test(file.name) ? 'image/gif' : 'image/png');
  const decoded = await decodeImageOrGifBytes(rawBytes, mimeType, file.name, decodeCap);
  return { decoded, rawBytes, mimeType };
}

/**
 * 将源帧序列按裁剪与抽帧参数适配到 125×91 黑底画布，联合量化为 16 色 RGB565（索引 0 固定纯黑）
 */
export function quantizeFramesToSgpkSlot(
  sourceFrames: HTMLCanvasElement[],
  opts: QuantizeSlotOptions,
): QuantizedSlotResult {
  const workCanvas = document.createElement('canvas');
  workCanvas.width = SGPK_WIDTH;
  workCanvas.height = SGPK_HEIGHT;
  const ctx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('无法创建 Canvas 上下文');

  const sampledFrames = sampleSourceFrames(sourceFrames, opts.maxFrames);
  const frameRgbas: Uint8ClampedArray[] = [];
  const colorCounts = new Map<number, number>();

  for (const src of sampledFrames) {
    drawCroppedFrameToSgpkCanvas(ctx, src, opts);

    const img = ctx.getImageData(0, 0, SGPK_WIDTH, SGPK_HEIGHT).data;
    if (opts.brightnessOffset !== 0) {
      const delta = opts.brightnessOffset * 2;
      for (let i = 0; i < img.length; i += 4) {
        if (img[i] === 0 && img[i + 1] === 0 && img[i + 2] === 0) continue;
        img[i] = Math.max(0, Math.min(255, img[i] + delta));
        img[i + 1] = Math.max(0, Math.min(255, img[i + 1] + delta));
        img[i + 2] = Math.max(0, Math.min(255, img[i + 2] + delta));
      }
    }

    frameRgbas.push(new Uint8ClampedArray(img));

    for (let i = 0; i < img.length; i += 4) {
      const c565 = rgb888ToRgb565(img[i], img[i + 1], img[i + 2]);
      if (c565 === 0) continue;
      colorCounts.set(c565, (colorCounts.get(c565) ?? 0) + 1);
    }
  }

  // 选取 15 个最具代表性的 RGB565 颜色（索引 0 固定为 0x0000 黑色）
  const candidates = Array.from(colorCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2048)
    .map(([c565, count]) => ({ c565, count, rgb: rgb565ToRgb888(c565) }));

  const palette = new Uint16Array(SGPK_PALETTE_COLORS);
  const palRgb: Array<[number, number, number]> = [[0, 0, 0]];
  palette[0] = 0x0000;

  const colorDistSq = (a: [number, number, number], b: [number, number, number]) => {
    const dr = a[0] - b[0];
    const dg = a[1] - b[1];
    const db = a[2] - b[2];
    return 4 * dr * dr + 2 * dg * dg + 4 * db * db;
  };

  for (let p = 1; p < SGPK_PALETTE_COLORS && candidates.length > 0; p++) {
    let bestIdx = 0;
    let bestScore = -1;
    for (let i = 0; i < candidates.length; i++) {
      let minDist = Infinity;
      for (const chosen of palRgb) {
        const d = colorDistSq(candidates[i].rgb, chosen);
        if (d < minDist) minDist = d;
      }
      const score = minDist * Math.sqrt(candidates[i].count);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    const picked = candidates.splice(bestIdx, 1)[0];
    palette[p] = picked.c565;
    palRgb.push(picked.rgb);
  }

  const nearestIdx = (r: number, g: number, b: number): number => {
    if (r < 10 && g < 10 && b < 10) return 0;
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < palRgb.length; i++) {
      const pr = palRgb[i];
      const dr = r - pr[0];
      const dg = g - pr[1];
      const db = b - pr[2];
      const d = 4 * dr * dr + 2 * dg * dg + 4 * db * db;
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    return best;
  };

  const indexedFrames: Uint8Array[] = [];
  let estimatedBytes = 32 + frameRgbas.length * 8;

  for (const rgba of frameRgbas) {
    const indices = new Uint8Array(SGPK_WIDTH * SGPK_HEIGHT);
    if (opts.dither === 'floyd') {
      const buf = new Float32Array(SGPK_WIDTH * SGPK_HEIGHT * 3);
      for (let i = 0; i < SGPK_WIDTH * SGPK_HEIGHT; i++) {
        buf[i * 3] = rgba[i * 4];
        buf[i * 3 + 1] = rgba[i * 4 + 1];
        buf[i * 3 + 2] = rgba[i * 4 + 2];
      }
      const spread = (x: number, y: number, er: number, eg: number, eb: number, w: number) => {
        if (x < 0 || x >= SGPK_WIDTH || y < 0 || y >= SGPK_HEIGHT) return;
        const o = (y * SGPK_WIDTH + x) * 3;
        buf[o] = Math.max(0, Math.min(255, buf[o] + er * w));
        buf[o + 1] = Math.max(0, Math.min(255, buf[o + 1] + eg * w));
        buf[o + 2] = Math.max(0, Math.min(255, buf[o + 2] + eb * w));
      };
      for (let y = 0; y < SGPK_HEIGHT; y++) {
        for (let x = 0; x < SGPK_WIDTH; x++) {
          const idx = y * SGPK_WIDTH + x;
          const r = buf[idx * 3];
          const g = buf[idx * 3 + 1];
          const b = buf[idx * 3 + 2];
          const pi = nearestIdx(r, g, b);
          indices[idx] = pi;
          const pr = palRgb[pi];
          const er = r - pr[0];
          const eg = g - pr[1];
          const eb = b - pr[2];
          spread(x + 1, y, er, eg, eb, 7 / 16);
          spread(x - 1, y + 1, er, eg, eb, 3 / 16);
          spread(x, y + 1, er, eg, eb, 5 / 16);
          spread(x + 1, y + 1, er, eg, eb, 1 / 16);
        }
      }
    } else {
      for (let i = 0; i < SGPK_WIDTH * SGPK_HEIGHT; i++) {
        indices[i] = nearestIdx(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]);
      }
    }

    indexedFrames.push(indices);
    const rle = encodeSgpkFrameRowRle(indices);
    estimatedBytes += rle ? rle.length : SGPK_FRAME_RAW_BYTES;
  }

  const slot: SgpkSlotInput = {
    slotIndex: opts.slotIndex,
    fps: indexedFrames.length > 1 ? Math.max(1, Math.min(20, opts.fps || 8)) : 0,
    paletteRgb565: palette,
    frames: indexedFrames,
  };

  return {
    slot,
    previewUrls: renderSgpkSlotToUrls(slot),
    estimatedBytes,
  };
}

/**
 * 将 SGPK v3 槽位（调色板 + 帧索引）渲染为 125×91 PNG 数据 URL 列表，用于 1:1 真实像素预览
 */
export function renderSgpkSlotToUrls(slot: {
  paletteRgb565: Uint16Array;
  frames: Uint8Array[];
}): string[] {
  const canvas = document.createElement('canvas');
  canvas.width = SGPK_WIDTH;
  canvas.height = SGPK_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];

  const palRgb = Array.from(slot.paletteRgb565, (c) => rgb565ToRgb888(c));
  const urls: string[] = [];

  for (const frame of slot.frames) {
    const imgData = ctx.createImageData(SGPK_WIDTH, SGPK_HEIGHT);
    const data = imgData.data;
    for (let i = 0; i < frame.length; i++) {
      const rgb = palRgb[frame[i] & 0x0f] ?? [0, 0, 0];
      const p = i * 4;
      data[p] = rgb[0];
      data[p + 1] = rgb[1];
      data[p + 2] = rgb[2];
      data[p + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
    urls.push(canvas.toDataURL('image/png'));
  }
  return urls;
}
