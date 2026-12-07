import {
  FACE_WIRE_AUTO,
  MINUTE_FACE_PLAN_MAX,
  SFNT_TOTAL_BYTES,
  base64ToBytes,
  bytesToBase64,
  computeSfntCrc32c,
  decodeSgpkV3,
  encodeSgpkV3,
  type BoardManifest,
  type SgpkSlotInput,
} from '@peekbit/protocol';
import { renderSfntToDataUrls } from '@/services/font/rasterizer';
import { renderSgpkSlotToUrls } from '@/services/media/quantizer';
import {
  buildDefaultAppearance,
  type AppearanceConfig,
  type EditableFontSource,
  type EditableMediaSource,
  type FontSlotItem,
  type FontTunerParams,
  type MediaEditParams,
  type MediaSlotItem,
} from '@/types/workbench';

export interface PbThemeEditableProjectV1 {
  version: 1;
  fonts?: Array<{
    slotIndex: 2 | 3;
    fileName?: string;
    rawB64?: string;
    params: FontTunerParams;
  }>;
  media?: Array<{
    slotIndex: number;
    fileName: string;
    mimeType: string;
    rawB64: string;
    params: MediaEditParams;
  }>;
}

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
    minuteFacePlan?: number[];
  };
  tags: {
    homeTags: number[];
    tagColors: AppearanceConfig['tagColors'];
    persistTags?: AppearanceConfig['persistTags'];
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
    offlineDimEnabled?: boolean;
    offlineDimBrightness?: number;
    offlineDimDelaySec?: number;
  };
  statusStyle: AppearanceConfig['agentStyle'];
  requiredActions: Array<{ key: string; requiredFeatures: number }>;
  /** 符合 RESOURCE_FORMATS.md 的双槽 SFNT v2 Base64（每槽 5,740 B）与 SGPK v3 媒体包 */
  facePack?: string;
  fontPack?: string;
  fontPack2?: string;
  studioWorkspace?: {
    fontSlots: Array<{ builtin: boolean; name: string; ff: string }>;
    mediaSlots: MediaSlotItem[];
  };
  /** 仅本地工程保存/导入携带的可二次编辑原始素材（原图/原 GIF/源字体与裁剪抽帧参数），不写入硬件也不上传社区 */
  editableProject?: PbThemeEditableProjectV1;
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
  /** true = 导出本地可编辑工程包（保留原始素材与编辑参数）；false = 精简发布资产（默认） */
  includeEditableSources?: boolean;
}): PbThemeV1Package {
  const { config } = params;
  const sgpkInputs: SgpkSlotInput[] = [];
  const editableMedia: NonNullable<PbThemeEditableProjectV1['media']> = [];
  params.mediaSlots.forEach((slot, idx) => {
    if (slot.kind === 'sgpk' && slot.paletteRgb565 && slot.frames && slot.frames.length > 0) {
      const slotIndex = slot.slotIndex ?? idx;
      sgpkInputs.push({
        slotIndex,
        fps: slot.fps ?? 0,
        paletteRgb565: slot.paletteRgb565,
        frames: slot.frames,
      });
      if (params.includeEditableSources && slot.source) {
        editableMedia.push({
          slotIndex,
          fileName: slot.source.fileName,
          mimeType: slot.source.mimeType,
          rawB64: bytesToBase64(slot.source.rawBytes),
          params: slot.source.params,
        });
      }
    }
  });

  const editableFonts: NonNullable<PbThemeEditableProjectV1['fonts']> = [];
  if (params.includeEditableSources) {
    ([2, 3] as const).forEach((slotIndex) => {
      const f = params.fontSlots[slotIndex];
      if (f?.source) {
        editableFonts.push({
          slotIndex,
          fileName: f.source.fileName,
          rawB64: f.source.rawBytes ? bytesToBase64(f.source.rawBytes) : undefined,
          params: f.source.params,
        });
      }
    });
  }

  const editableProject: PbThemeEditableProjectV1 | undefined =
    params.includeEditableSources && (editableFonts.length > 0 || editableMedia.length > 0)
      ? {
          version: 1,
          fonts: editableFonts.length > 0 ? editableFonts : undefined,
          media: editableMedia.length > 0 ? editableMedia : undefined,
        }
      : undefined;
  let facePackB64: string | undefined;
  if (sgpkInputs.length > 0) {
    try {
      facePackB64 = bytesToBase64(encodeSgpkV3(sgpkInputs).body);
    } catch {
      // 超出容量时略过内嵌
    }
  }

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
      minuteFacePlan: config.minuteFacePlan.slice(0, MINUTE_FACE_PLAN_MAX),
    },
    tags: {
      homeTags: config.homeTags,
      tagColors: config.tagColors,
      persistTags: config.persistTags,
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
      offlineDimEnabled: config.offlineDimEnabled,
      offlineDimBrightness: config.offlineDimBrightness,
      offlineDimDelaySec: config.offlineDimDelaySec,
    },
    statusStyle: config.agentStyle,
    requiredActions: [],
    facePack: facePackB64,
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
      mediaSlots: [],
    },
    editableProject,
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
  editableSourceCount: number;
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
    minuteFacePlan:
      Array.isArray(pkg.clock.minuteFacePlan) && pkg.clock.minuteFacePlan.length > 0
        ? pkg.clock.minuteFacePlan
            .slice(0, MINUTE_FACE_PLAN_MAX)
            .map((id) => Number(id) >>> 0)
        : [FACE_WIRE_AUTO],
    homeTags: pkg.tags?.homeTags ?? base.homeTags,
    tagColors:
      Array.isArray(pkg.tags?.tagColors) && pkg.tags.tagColors.length === 8
        ? pkg.tags.tagColors
        : base.tagColors,
    persistTags:
      Array.isArray(pkg.tags?.persistTags) && pkg.tags.persistTags.length === 2
        ? pkg.tags.persistTags
        : base.persistTags,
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
    offlineDimEnabled: pkg.brightness?.offlineDimEnabled ?? base.offlineDimEnabled,
    offlineDimBrightness: pkg.brightness?.offlineDimBrightness ?? base.offlineDimBrightness,
    offlineDimDelaySec: pkg.brightness?.offlineDimDelaySec ?? base.offlineDimDelaySec,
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

  let editableSourceCount = 0;
  const editableFontMap = new Map<number, EditableFontSource>();
  const editableMediaMap = new Map<number, EditableMediaSource>();

  if (pkg.editableProject?.version === 1) {
    for (const ef of pkg.editableProject.fonts ?? []) {
      try {
        const rawBytes = ef.rawB64 ? base64ToBytes(ef.rawB64) : undefined;
        editableFontMap.set(ef.slotIndex, {
          fileName: ef.fileName,
          rawBytes,
          params: ef.params,
        });
        editableSourceCount += 1;
      } catch {
        // 忽略损坏的源字体数据
      }
    }
    for (const em of pkg.editableProject.media ?? []) {
      try {
        if (!em.rawB64) continue;
        editableMediaMap.set(em.slotIndex, {
          fileName: em.fileName,
          mimeType: em.mimeType,
          rawBytes: base64ToBytes(em.rawB64),
          params: em.params,
        });
        editableSourceCount += 1;
      } catch {
        // 忽略损坏的源媒体数据
      }
    }
  }

  let restoredFontSlots: FontSlotItem[] | undefined;
  if (pkg.studioWorkspace?.fontSlots && pkg.studioWorkspace.fontSlots.length === 4) {
    restoredFontSlots = pkg.studioWorkspace.fontSlots.map((s, idx) => {
      const hydrated =
        idx === 2
          ? hydrateFontSlot(s, pkg.fontPack)
          : idx === 3
            ? hydrateFontSlot(s, pkg.fontPack2)
            : { ...s };
      const source = editableFontMap.get(idx);
      return source ? { ...hydrated, source } : hydrated;
    });
  }

  let restoredMediaSlots: MediaSlotItem[] | undefined;
  if (pkg.facePack) {
    try {
      const body = base64ToBytes(pkg.facePack);
      const decoded = decodeSgpkV3(body);
      restoredMediaSlots = decoded.map((s) => {
        const source = editableMediaMap.get(s.slotIndex);
        return {
          kind: 'sgpk',
          slotIndex: s.slotIndex,
          name: source
            ? source.fileName.replace(/\.[^.]+$/, '')
            : `槽位 #${String(s.slotIndex + 1).padStart(2, '0')}`,
          fps: s.fps,
          paletteRgb565: s.paletteRgb565,
          frames: s.frames,
          previewUrls: renderSgpkSlotToUrls(s),
          encodedBytes: s.encodedBytes,
          gif: s.frames.length > 1,
          source,
        };
      });
    } catch {
      // 忽略损坏的 facePack
    }
  }

  return {
    pkg,
    config,
    fontSlots: restoredFontSlots,
    mediaSlots: restoredMediaSlots,
    editableSourceCount,
  };
}
