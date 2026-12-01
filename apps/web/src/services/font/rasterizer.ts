import {
  SFNT_GLYPH_HEIGHT,
  SFNT_GLYPH_WIDTH,
  computeSfntCrc32c,
  decodeSfntV2Glyph,
  encodeSfntV2,
} from '@peekbit/protocol';

export interface RasterizeFontOptions {
  fontFamily: string;
  fontSize: number; // 48..96
  scaleX: number; // 0.6..1.3
  weight: number; // 400..900
  offsetY: number; // -16..16
  threshold: number; // 30..220 (alpha/luma cutoff)
}

export interface RasterizedSfntResult {
  sfntBytes: Uint8Array;
  crc32c: number;
  glyphUrls: string[];
  previewStripUrl: string;
}

let customFontCounter = 0;

/**
 * 从原始字节加载字体（用于本地可编辑工程还原）
 */
export async function loadTtfFontBytes(
  rawBytes: Uint8Array,
  fileName: string,
): Promise<{
  familyName: string;
  displayName: string;
}> {
  customFontCounter += 1;
  const familyName = `PeekBitCustomFont_${customFontCounter}`;
  const face = new FontFace(familyName, rawBytes.slice().buffer);
  await face.load();
  document.fonts.add(face);
  const displayName = fileName.replace(/\.(ttf|otf|woff2?)$/i, '');
  return { familyName: `'${familyName}'`, displayName };
}

/**
 * 使用浏览器原生 FontFace API 加载本地 .ttf / .otf 字体文件，零外部依赖
 */
export async function loadLocalTtfFont(file: File): Promise<{
  familyName: string;
  displayName: string;
  rawBytes: Uint8Array;
  fileName: string;
}> {
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  const loaded = await loadTtfFontBytes(rawBytes, file.name);
  return {
    ...loaded,
    rawBytes,
    fileName: file.name,
  };
}

/**
 * 将指定字体光栅化为 10 个 52×82 1bpp 点阵并打包为精确 5,740 B SFNT v2
 */
export function rasterizeFontToSfnt(
  opts: RasterizeFontOptions,
): RasterizedSfntResult {
  const canvas = document.createElement('canvas');
  canvas.width = SFNT_GLYPH_WIDTH;
  canvas.height = SFNT_GLYPH_HEIGHT;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('无法创建 Canvas 2D 上下文');
  }

  const glyphs: Uint8Array[] = [];
  for (let d = 0; d < 10; d++) {
    ctx.clearRect(0, 0, SFNT_GLYPH_WIDTH, SFNT_GLYPH_HEIGHT);
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${opts.weight} ${opts.fontSize}px ${opts.fontFamily}, sans-serif`;
    ctx.translate(SFNT_GLYPH_WIDTH / 2, SFNT_GLYPH_HEIGHT / 2 + opts.offsetY);
    ctx.scale(opts.scaleX, 1);
    ctx.fillText(String(d), 0, 0);
    ctx.restore();

    const img = ctx.getImageData(0, 0, SFNT_GLYPH_WIDTH, SFNT_GLYPH_HEIGHT).data;
    const px = new Uint8Array(SFNT_GLYPH_WIDTH * SFNT_GLYPH_HEIGHT);
    for (let i = 0; i < px.length; i++) {
      const alpha = img[i * 4 + 3];
      px[i] = alpha >= opts.threshold ? 1 : 0;
    }
    glyphs.push(px);
  }

  const sfntBytes = encodeSfntV2(glyphs);
  const crc = computeSfntCrc32c(sfntBytes);
  const rendered = renderSfntToDataUrls(sfntBytes);
  return {
    sfntBytes,
    crc32c: crc,
    glyphUrls: rendered.glyphUrls,
    previewStripUrl: rendered.previewStripUrl,
  };
}

/**
 * 将 5,740 B SFNT v2 点阵解码渲染为 10 张 52×82 PNG 预览与 1 张 "0148" 槽位缩略图
 */
export function renderSfntToDataUrls(
  sfntBytes: Uint8Array,
  fgRgba: [number, number, number, number] = [255, 255, 255, 255],
): { glyphUrls: string[]; previewStripUrl: string } {
  const canvas = document.createElement('canvas');
  canvas.width = SFNT_GLYPH_WIDTH;
  canvas.height = SFNT_GLYPH_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { glyphUrls: [], previewStripUrl: '' };
  }

  const glyphUrls: string[] = [];
  const decodedGlyphs: Uint8Array[] = [];

  for (let d = 0; d < 10; d++) {
    const px = decodeSfntV2Glyph(sfntBytes, d);
    decodedGlyphs.push(px);
    const imgData = ctx.createImageData(SFNT_GLYPH_WIDTH, SFNT_GLYPH_HEIGHT);
    const data = imgData.data;
    for (let i = 0; i < px.length; i++) {
      if (px[i]) {
        const p = i * 4;
        data[p] = fgRgba[0];
        data[p + 1] = fgRgba[1];
        data[p + 2] = fgRgba[2];
        data[p + 3] = fgRgba[3];
      }
    }
    ctx.putImageData(imgData, 0, 0);
    glyphUrls.push(canvas.toDataURL('image/png'));
  }

  // 生成槽位预览条（"0148" 4 字符）
  const stripDigits = [0, 1, 4, 8];
  const gap = 8;
  const stripCanvas = document.createElement('canvas');
  stripCanvas.width = stripDigits.length * SFNT_GLYPH_WIDTH + (stripDigits.length - 1) * gap;
  stripCanvas.height = SFNT_GLYPH_HEIGHT;
  const sCtx = stripCanvas.getContext('2d');
  if (sCtx) {
    stripDigits.forEach((digit, idx) => {
      const px = decodedGlyphs[digit];
      const imgData = sCtx.createImageData(SFNT_GLYPH_WIDTH, SFNT_GLYPH_HEIGHT);
      const data = imgData.data;
      for (let i = 0; i < px.length; i++) {
        if (px[i]) {
          const p = i * 4;
          data[p] = fgRgba[0];
          data[p + 1] = fgRgba[1];
          data[p + 2] = fgRgba[2];
          data[p + 3] = fgRgba[3];
        }
      }
      sCtx.putImageData(imgData, idx * (SFNT_GLYPH_WIDTH + gap), 0);
    });
  }

  return {
    glyphUrls,
    previewStripUrl: stripCanvas.toDataURL('image/png'),
  };
}
