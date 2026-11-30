import { useEffect, useState } from 'react';
import {
  SFNT_TOTAL_BYTES,
  base64ToBytes,
  computeSfntCrc32c,
  decodeSgpkV3,
} from '@peekbit/protocol';
import { renderSfntToDataUrls } from '@/services/font/rasterizer';
import { renderSgpkSlotToUrls } from '@/services/media/quantizer';
import { parsePbThemeV1 } from '@/services/theme/pbtheme';
import { buildDefaultAppearance, type AppearanceConfig } from '@/types/workbench';
import { httpCloudProvider } from './httpProvider';
import type {
  CommunityPlaceholderItem,
  ResolvedCommunityFont,
  ResolvedCommunityMedia,
  ResolvedCommunityPayload,
} from './types';

const payloadCache = new Map<string, ResolvedCommunityPayload>();
const inflightMap = new Map<string, Promise<ResolvedCommunityPayload>>();

function cacheKeyOf(item: CommunityPlaceholderItem): string {
  return `${item.id}:${item.directPayloadPath || item.payloadUrl || 'mock'}`;
}

function buildMockConfig(item: CommunityPlaceholderItem): AppearanceConfig {
  const base = buildDefaultAppearance();
  const cfg = item.cfg;
  if (!cfg) return base;

  const next: AppearanceConfig = {
    ...base,
    previewScreen: cfg.mode ?? base.previewScreen,
    cardEnabled: cfg.cardEnabled ?? base.cardEnabled,
    cardBgHex: cfg.tb ?? base.cardBgHex,
    fontA: item.mockFonts?.[0]?.fontFamily ?? item.fontFamily ?? base.fontA,
  };

  if (cfg.fa) {
    const hexes = cfg.fa.match(/#[0-9a-fA-F]{6}/g);
    if (hexes && hexes.length >= 2) {
      next.clockColors = next.clockColors.map(() => ({
        mode: 2 as const,
        topHex: hexes[0],
        bottomHex: hexes[1],
      }));
    } else if (hexes && hexes.length === 1) {
      next.defaultColorHex = hexes[0];
    }
  }

  return next;
}

function resolveMockPayload(item: CommunityPlaceholderItem): ResolvedCommunityPayload {
  const customFonts: ResolvedCommunityFont[] = [];
  const mediaItems: ResolvedCommunityMedia[] = [];

  if (item.type === 'font') {
    customFonts.push({
      slotIndex: 0,
      name: item.fontFamily ? item.fontFamily.replace(/'/g, '') : item.title,
      fontFamily: item.fontFamily ?? "'Chakra Petch'",
      fontGradient: item.fontGradient,
    });
  } else if (item.mockFonts && item.mockFonts.length > 0) {
    item.mockFonts.slice(0, 2).forEach((mf, idx) => {
      customFonts.push({
        slotIndex: (idx === 0 ? 0 : 1) as 0 | 1,
        name: mf.name,
        fontFamily: mf.fontFamily,
        fontGradient: mf.fontGradient,
      });
    });
  }

  if (item.sprites && item.sprites.length > 0) {
    item.sprites.forEach((sp, idx) => {
      mediaItems.push({
        slotIndex: idx,
        name: `${sp}`,
        fps: item.gifBadge ? 8 : 0,
        isGif: Boolean(item.gifBadge),
        sprite: sp,
      });
    });
  }

  return {
    status: 'ready',
    config:
      item.type === 'theme' || item.type === 'pack'
        ? buildMockConfig(item)
        : undefined,
    customFonts,
    mediaItems,
  };
}

function decodeFontFromB64(
  b64: string | undefined,
  slotIndex: 0 | 1,
  fallbackName: string,
): ResolvedCommunityFont | null {
  if (!b64) return null;
  try {
    const bytes = base64ToBytes(b64);
    if (bytes.length !== SFNT_TOTAL_BYTES) return null;
    const crc32c = computeSfntCrc32c(bytes);
    const rendered = renderSfntToDataUrls(bytes);
    return {
      slotIndex,
      name: fallbackName,
      sfntBytes: bytes,
      crc32c,
      glyphUrls: rendered.glyphUrls,
      previewStripUrl: rendered.previewStripUrl,
    };
  } catch {
    return null;
  }
}

async function fetchAndDecodeItem(
  item: CommunityPlaceholderItem,
): Promise<ResolvedCommunityPayload> {
  if (!item.directPayloadPath && !item.payloadUrl) {
    return resolveMockPayload(item);
  }

  try {
    if (item.type === 'font') {
      const bytes = await httpCloudProvider.fetchCommunityPayloadBytes(item);
      if (bytes.length !== SFNT_TOTAL_BYTES) {
        throw new Error(`字库字节长度异常：${bytes.length} B`);
      }
      const crc32c = computeSfntCrc32c(bytes);
      const rendered = renderSfntToDataUrls(bytes);
      return {
        status: 'ready',
        customFonts: [
          {
            slotIndex: 0,
            name: item.fontFamily || item.title,
            sfntBytes: bytes,
            crc32c,
            glyphUrls: rendered.glyphUrls,
            previewStripUrl: rendered.previewStripUrl,
          },
        ],
        mediaItems: [],
      };
    }

    if (item.type === 'gif') {
      const bytes = await httpCloudProvider.fetchCommunityPayloadBytes(item);
      const decoded = decodeSgpkV3(bytes);
      const mediaItems: ResolvedCommunityMedia[] = decoded.map((s) => ({
        slotIndex: s.slotIndex,
        name: `#${String(s.slotIndex + 1).padStart(2, '0')}`,
        fps: s.fps,
        isGif: s.frames.length > 1,
        previewUrls: renderSgpkSlotToUrls(s),
        paletteRgb565: s.paletteRgb565,
        frames: s.frames,
        encodedBytes: s.encodedBytes,
      }));
      return {
        status: 'ready',
        customFonts: [],
        mediaItems,
      };
    }

    const jsonText = await httpCloudProvider.fetchCommunityPayloadText(item);
    const loaded = parsePbThemeV1(jsonText);

    const customFonts: ResolvedCommunityFont[] = [];
    if (loaded.fontSlots) {
      const s2 = loaded.fontSlots[2];
      if (s2?.sfntBytes && s2.sfntBytes.length === SFNT_TOTAL_BYTES) {
        customFonts.push({
          slotIndex: 0,
          name: s2.name || '自定义字体 1',
          sfntBytes: s2.sfntBytes,
          crc32c: s2.crc32c,
          glyphUrls: s2.glyphUrls,
          previewStripUrl: s2.previewStripUrl,
        });
      }
      const s3 = loaded.fontSlots[3];
      if (s3?.sfntBytes && s3.sfntBytes.length === SFNT_TOTAL_BYTES) {
        customFonts.push({
          slotIndex: 1,
          name: s3.name || '自定义字体 2',
          sfntBytes: s3.sfntBytes,
          crc32c: s3.crc32c,
          glyphUrls: s3.glyphUrls,
          previewStripUrl: s3.previewStripUrl,
        });
      }
    } else {
      // 兼容没有 studioWorkspace 字段的 .pbtheme 包
      const f0 = decodeFontFromB64(loaded.pkg.fontPack, 0, '自定义字体 1');
      if (f0) customFonts.push(f0);
      const f1 = decodeFontFromB64(loaded.pkg.fontPack2, 1, '自定义字体 2');
      if (f1) customFonts.push(f1);
    }

    const mediaItems: ResolvedCommunityMedia[] = (loaded.mediaSlots ?? [])
      .filter((m) => m.kind === 'sgpk' && m.frames && m.frames.length > 0)
      .map((m, idx) => ({
        slotIndex: m.slotIndex ?? idx,
        name: m.name || `#${String((m.slotIndex ?? idx) + 1).padStart(2, '0')}`,
        fps: m.fps ?? 0,
        isGif: Boolean(m.gif || (m.frames && m.frames.length > 1)),
        previewUrls: m.previewUrls,
        paletteRgb565: m.paletteRgb565,
        frames: m.frames,
        encodedBytes: m.encodedBytes,
      }));

    return {
      status: 'ready',
      config: loaded.config,
      customFonts,
      mediaItems,
    };
  } catch (err) {
    return {
      status: 'error',
      customFonts: [],
      mediaItems: [],
      error: err instanceof Error ? err.message : '解析失败',
    };
  }
}

export function getCachedCommunityPayload(
  item: CommunityPlaceholderItem,
): ResolvedCommunityPayload | undefined {
  return payloadCache.get(cacheKeyOf(item));
}

export function useCommunityPayloads(
  items: CommunityPlaceholderItem[],
): Record<number, ResolvedCommunityPayload> {
  const [resolvedMap, setResolvedMap] = useState<
    Record<number, ResolvedCommunityPayload>
  >(() => {
    const initial: Record<number, ResolvedCommunityPayload> = {};
    for (const item of items) {
      const key = cacheKeyOf(item);
      const cached = payloadCache.get(key);
      if (cached) {
        initial[item.id] = cached;
      } else if (!item.directPayloadPath && !item.payloadUrl) {
        const mock = resolveMockPayload(item);
        payloadCache.set(key, mock);
        initial[item.id] = mock;
      }
    }
    return initial;
  });

  useEffect(() => {
    let cancelled = false;
    const pending: CommunityPlaceholderItem[] = [];
    const immediateUpdates: Record<number, ResolvedCommunityPayload> = {};

    for (const item of items) {
      const key = cacheKeyOf(item);
      const cached = payloadCache.get(key);
      if (cached) {
        immediateUpdates[item.id] = cached;
      } else if (!item.directPayloadPath && !item.payloadUrl) {
        const mock = resolveMockPayload(item);
        payloadCache.set(key, mock);
        immediateUpdates[item.id] = mock;
      } else {
        immediateUpdates[item.id] = {
          status: 'loading',
          customFonts: [],
          mediaItems: [],
        };
        pending.push(item);
      }
    }

    setResolvedMap((prev) => ({ ...prev, ...immediateUpdates }));

    if (pending.length === 0) return;

    // 并发限流（最多 4 路并发解码，避免主线程卡顿）
    const CONCURRENCY = 4;
    let cursor = 0;

    const runWorker = async () => {
      while (!cancelled && cursor < pending.length) {
        const item = pending[cursor++];
        const key = cacheKeyOf(item);
        let task = inflightMap.get(key);
        if (!task) {
          task = fetchAndDecodeItem(item);
          inflightMap.set(key, task);
        }
        const result = await task;
        inflightMap.delete(key);
        payloadCache.set(key, result);
        if (!cancelled) {
          setResolvedMap((prev) => ({ ...prev, [item.id]: result }));
        }
      }
    };

    const workers = Array.from(
      { length: Math.min(CONCURRENCY, pending.length) },
      () => runWorker(),
    );
    void Promise.all(workers);

    return () => {
      cancelled = true;
    };
  }, [items]);

  return resolvedMap;
}
