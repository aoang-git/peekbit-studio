import type { BoardManifest } from '@peekbit/protocol';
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
  studioWorkspace?: {
    fontSlots: FontSlotItem[];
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
    studioWorkspace: {
      fontSlots: params.fontSlots,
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

  return {
    pkg,
    config,
    fontSlots: pkg.studioWorkspace?.fontSlots,
    mediaSlots: pkg.studioWorkspace?.mediaSlots,
  };
}
