import {
  SFNT_TOTAL_BYTES,
  base64ToBytes,
  bytesToBase64,
  computeSfntCrc32c,
  type BoardManifest,
} from '@peekbit/protocol';
import { renderSfntToDataUrls } from '@/services/font/rasterizer';
import {
  buildDefaultAppearance,
  type AppearanceConfig,
  type FontSlotItem,
  type MediaSlotItem,
} from '@/types/workbench';

/**
 * 纯语义 .pbtheme v1 本地配置包（符合 peekbit-spec/contracts/RESOURCE_FORMATS.md 与 ADR-005）
 * 严禁包含 0x3F / 0x5B 裸 Flash 二进制镜像。
 */
export interface PbThemeV1Package {
  schemaVersion: 1;
  targetBoards: string[];
  firmwareId?: string;
  title: string;
  author?: string;
  description?: string;
  exportedAt: string;
  clock: {
    skin: number;
    animation: number;
    savedOrientation: 0 | 1;
    defaultColorHex: string;
    clockColors: AppearanceConfig['clockColors'];
    cardEnabled: boolean;
    cardBgHex: string;
    minuteFaceEnabled: boolean;
    minuteTriggerSecond: number;
    durationSeconds: number;
  };
  tags: {
    homeTags: number[];
    tagColors: AppearanceConfig['tagColors'];
  };
  faceAppearance: {
    faceFgHex: string;
    faceEyeHex: string;
    faceBadgeHex: string;
    badgeVisible: boolean;
    badgePos: 0 | 1 | 2 | 3;
    startupBeep: boolean;
  };
  brightness: {
    defaultBrightness: number;
    nightBrightness: number;
    nightStartHour: number;
    nightEndHour: number;
  };
  statusStyle: AppearanceConfig['agentStyle'];
  requiredActions: Array<{ key: string; requiredFeatures: number }>;
  /** 符合 RESOURCE_FORMATS.md 的双槽 SFNT v2 Base64（每槽 5,740 B） */
  fontPack?: string;
  fontPack2?: string;
  studioWorkspace?: {
    fontSlots: Array<{ builtin: boolean; name: string; ff: string }>;
    mediaSlots: MediaSlotItem[];
  };
}

export function buildPbThemeV1(params: {
  title: string;
  description?: string;
  author?: string;
  board: BoardManifest;
  firmwareId?: string;
  config: AppearanceConfig;
  fontSlots: FontSlotItem[];
  mediaSlots: MediaSlotItem[];
}): PbThemeV1Package {
  const { config } = params;
  return {
    schemaVersion: 1,
    targetBoards: [params.board.boardId],
    firmwareId: params.firmwareId,
    title: params.title.trim() || '我的 PeekBit 配置',
    author: params.author ?? 'renxi',
    description: params.description ?? '',
    exportedAt: new Date().toISOString(),
    clock: {
      skin: config.skin,
      animation: config.animation,
      savedOrientation: config.savedOrientation,
      defaultColorHex: config.defaultColorHex,
      clockColors: config.clockColors,
      cardEnabled: config.cardEnabled,
      cardBgHex: config.cardBgHex,
      minuteFaceEnabled: config.minuteFaceEnabled,
      minuteTriggerSecond: config.minuteTriggerSecond,
      durationSeconds: config.durationSeconds,
    },
    tags: {
      homeTags: config.homeTags,
      tagColors: config.tagColors,
    },
    faceAppearance: {
      faceFgHex: config.faceFgHex,
      faceEyeHex: config.faceEyeHex,
      faceBadgeHex: config.faceBadgeHex,
      badgeVisible: config.badgeVisible,
      badgePos: config.badgePos,
      startupBeep: config.startupBeep,
    },
    brightness: {
      defaultBrightness: config.defaultBrightness,
      nightBrightness: config.nightBrightness,
      nightStartHour: config.nightStartHour,
      nightEndHour: config.nightEndHour,
    },
    statusStyle: config.agentStyle,
    requiredActions: [],
    fontPack: params.fontSlots[2]?.sfntBytes
      ? bytesToBase64(params.fontSlots[2].sfntBytes)
      : undefined,
    fontPack2: params.fontSlots[3]?.sfntBytes
      ? bytesToBase64(params.fontSlots[3].sfntBytes)
      : undefined,
    studioWorkspace: {
      fontSlots: params.fontSlots.map((f) => ({
        builtin: f.builtin,
        name: f.name,
        ff: f.ff,
      })),
      mediaSlots: params.mediaSlots,
    },
  };
}

export function downloadPbThemeV1(pkg: PbThemeV1Package): void {
  const json = JSON.stringify(pkg, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = pkg.title.replace(/[\\/:*?"<>|]/g, '_');
  a.href = url;
  a.download = `${safeName}.pbtheme`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parsePbThemeV1(rawText: string): {
  pkg: PbThemeV1Package;
  config: AppearanceConfig;
  fontSlots?: FontSlotItem[];
  mediaSlots?: MediaSlotItem[];
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('配置文件不是合法的 JSON 格式');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('无效的 .pbtheme 配置文件');
  }

  const obj = parsed as Record<string, unknown>;
  if ('rawFlash' in obj || 'themeSettings256' in obj || 'extSettings256' in obj) {
    throw new Error('拒绝加载：.pbtheme v1 禁止包含裸 Flash 二进制镜像');
  }
  if (obj.schemaVersion !== 1 || !obj.clock || !obj.title) {
    throw new Error('不支持的配置版本（仅支持纯语义 .pbtheme v1）');
  }

  const pkg = parsed as PbThemeV1Package;
  const base = buildDefaultAppearance();
  const config: AppearanceConfig = {
    ...base,
    skin: pkg.clock.skin ?? base.skin,
    animation: pkg.clock.animation ?? base.animation,
    savedOrientation: pkg.clock.savedOrientation ?? base.savedOrientation,
    defaultColorHex: pkg.clock.defaultColorHex ?? base.defaultColorHex,
    clockColors:
      Array.isArray(pkg.clock.clockColors) && pkg.clock.clockColors.length === 8
        ? pkg.clock.clockColors
        : base.clockColors,
    cardEnabled: pkg.clock.cardEnabled ?? base.cardEnabled,
    cardBgHex: pkg.clock.cardBgHex ?? base.cardBgHex,
    minuteFaceEnabled: pkg.clock.minuteFaceEnabled ?? base.minuteFaceEnabled,
    minuteTriggerSecond: pkg.clock.minuteTriggerSecond ?? base.minuteTriggerSecond,
    durationSeconds: pkg.clock.durationSeconds ?? base.durationSeconds,
    homeTags: pkg.tags?.homeTags ?? base.homeTags,
    tagColors:
      Array.isArray(pkg.tags?.tagColors) && pkg.tags.tagColors.length === 8
        ? pkg.tags.tagColors
        : base.tagColors,
    faceFgHex: pkg.faceAppearance?.faceFgHex ?? base.faceFgHex,
    faceEyeHex: pkg.faceAppearance?.faceEyeHex ?? base.faceEyeHex,
    faceBadgeHex: pkg.faceAppearance?.faceBadgeHex ?? base.faceBadgeHex,
    badgeVisible: pkg.faceAppearance?.badgeVisible ?? base.badgeVisible,
    badgePos: pkg.faceAppearance?.badgePos ?? base.badgePos,
    startupBeep: pkg.faceAppearance?.startupBeep ?? base.startupBeep,
    defaultBrightness: pkg.brightness?.defaultBrightness ?? base.defaultBrightness,
    nightBrightness: pkg.brightness?.nightBrightness ?? base.nightBrightness,
    nightStartHour: pkg.brightness?.nightStartHour ?? base.nightStartHour,
    nightEndHour: pkg.brightness?.nightEndHour ?? base.nightEndHour,
    agentStyle: pkg.statusStyle ? { ...base.agentStyle, ...pkg.statusStyle } : base.agentStyle,
  };

  const hydrateFontSlot = (
    baseSlot: { builtin: boolean; name: string; ff: string },
    b64?: string,
  ): FontSlotItem => {
    if (!b64) return { ...baseSlot };
    try {
      const bytes = base64ToBytes(b64);
      if (bytes.length === SFNT_TOTAL_BYTES) {
        const crc = computeSfntCrc32c(bytes);
        const rendered = renderSfntToDataUrls(bytes);
        return {
          ...baseSlot,
          sfntBytes: bytes,
          crc32c: crc,
          previewStripUrl: rendered.previewStripUrl,
          glyphUrls: rendered.glyphUrls,
        };
      }
    } catch {
      // 忽略损坏的 Base64
    }
    return { ...baseSlot };
  };

  let restoredFontSlots: FontSlotItem[] | undefined;
  if (pkg.studioWorkspace?.fontSlots && pkg.studioWorkspace.fontSlots.length === 4) {
    restoredFontSlots = pkg.studioWorkspace.fontSlots.map((s, idx) =>
      idx === 2
        ? hydrateFontSlot(s, pkg.fontPack)
        : idx === 3
          ? hydrateFontSlot(s, pkg.fontPack2)
          : { ...s },
    );
  }

  return {
    pkg,
    config,
    fontSlots: restoredFontSlots,
    mediaSlots: pkg.studioWorkspace?.mediaSlots,
  };
}
