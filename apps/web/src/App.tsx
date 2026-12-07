import { useEffect, useRef, useState } from 'react';
import { Box, LogOut, Moon, Search, ShieldCheck, Sun, User, X } from 'lucide-react';
import {
  BoardRegistry,
  computeSfntCrc32c,
  customSlotIndexFromWireId,
  customWireIdFromSlotIndex,
  decodeSgpkV3,
  DEFAULT_BUILTIN_FACE_CATALOG,
  encodeSgpkV3,
  FACE_WIRE_AUTO,
  FirmwareRegistry,
  isCustomFaceWireId,
  SFNT_TOTAL_BYTES,
  SGPK_BODY_MAX_BYTES,
  SGPK_MAX_SLOTS,
  SGPK_MAX_TOTAL_FRAMES,
  UFW1_FEATURES,
  type BoardManifest,
  type FaceCatalogItem,
  type SgpkSlotInput,
} from '@peekbit/protocol';
import { validateCustomTextByCharset } from '@/lib/fontCharset';
import { CommunityPanel } from '@/features/community/CommunityPanel';
import { ResourceConsole } from '@/features/console/ResourceConsole';
import { HardwarePanel } from '@/features/hardware/HardwarePanel';
import { AdminConsoleModal, type AdminTab } from '@/features/modals/AdminConsoleModal';
import { AuthModal } from '@/features/modals/AuthModal';
import {
  DownloadsModal,
  FontTunerModal,
  ShareModal,
  SlotEditorModal,
  type PublishCommunityPayload,
} from '@/features/modals/WorkbenchModals';
import { httpCloudProvider } from '@/services/cloud/httpProvider';
import { mockCloudProvider } from '@/services/cloud/mockProvider';
import type {
  CloudUser,
  CommunityPlaceholderItem,
  FirmwareCatalogItem,
  ResolvedCommunityFont,
  ResolvedCommunityMedia,
  ResolvedCommunityPayload,
} from '@/services/cloud/types';
import { useDeviceSession } from '@/services/device/useDeviceSession';
import { renderSfntToDataUrls } from '@/services/font/rasterizer';
import {
  getCachedSfnt,
  getCachedSgpk,
  putCachedSfnt,
  putCachedSgpk,
} from '@/services/font/resourceCache';
import { renderSgpkSlotToUrls } from '@/services/media/quantizer';
import {
  buildPbThemeV1,
  downloadPbThemeV1,
  parsePbThemeV1,
} from '@/services/theme/pbtheme';
import {
  buildDefaultAppearance,
  type AppearanceConfig,
  type FontSlotItem,
  type MediaSlotItem,
} from '@/types/workbench';

const INITIAL_MEDIA_SLOTS: MediaSlotItem[] = [
  { kind: 'face' },
  { kind: 'spr', sprite: 'ghost', gif: true },
  { kind: 'spr', sprite: 'cat' },
  { kind: 'grad', gradient: 'linear-gradient(135deg,#ffb27a,#d4456b)' },
  { kind: 'spr', sprite: 'heart' },
  { kind: 'spr', sprite: 'invader', gif: true },
  { kind: 'spr', sprite: 'star' },
  { kind: 'spr', sprite: 'mushroom' },
  { kind: 'spr', sprite: 'coffee', gif: true },
  { kind: 'grad', gradient: 'linear-gradient(160deg,#5ef3ff,#8b6cff)' },
  { kind: 'face', color: '#ffd1a8' },
  { kind: 'spr', sprite: 'ghost', override: { a: '#ff6ad5' } },
];

const INITIAL_FONT_SLOTS: FontSlotItem[] = [
  { builtin: true, name: 'Chakra Petch', ff: "'Chakra Petch'" },
  { builtin: true, name: 'Rajdhani', ff: "'Rajdhani'" },
  { builtin: false, name: '', ff: '' },
  { builtin: false, name: '', ff: '' },
];

const DOWNLOADS_GUIDE_KEY = 'peekbit-studio:guide-downloads-seen';

function formatNowHhmmss(): string {
  const d = new Date();
  return (
    String(d.getHours()).padStart(2, '0') +
    String(d.getMinutes()).padStart(2, '0') +
    String(d.getSeconds()).padStart(2, '0')
  );
}

export function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    document.documentElement.dataset.theme === 'light' ? 'light' : 'dark',
  );
  const [selectedBoard, setSelectedBoard] = useState<BoardManifest | null>(null);
  const [timeText, setTimeText] = useState<string>(() => formatNowHhmmss());
  const [searchQuery, setSearchQuery] = useState('');
  const [communityItems, setCommunityItems] = useState<CommunityPlaceholderItem[]>([]);
  const [firmwares, setFirmwares] = useState<FirmwareCatalogItem[]>([]);
  const [config, setConfig] = useState<AppearanceConfig>(() => buildDefaultAppearance());
  const [fontSlots, setFontSlots] = useState<FontSlotItem[]>(INITIAL_FONT_SLOTS);
  const [activeFontSlot, setActiveFontSlot] = useState(0);
  const [mediaSlots, setMediaSlots] = useState<MediaSlotItem[]>(INITIAL_MEDIA_SLOTS);
  const [builtinFaces, setBuiltinFaces] = useState<FaceCatalogItem[]>(() => [
    ...DEFAULT_BUILTIN_FACE_CATALOG,
  ]);
  const [syncStatusText, setSyncStatusText] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  // 记录实机当前已安装的资源 CRC，供「一键写入」做智能增量跳过
  const deviceFontCrcsRef = useRef<[number, number]>([0, 0]);
  const deviceMediaCrcRef = useRef<number | null>(null);

  const [downloadsOpen, setDownloadsOpen] = useState(false);
  const [showDownloadsGuide, setShowDownloadsGuide] = useState<boolean>(() => {
    try {
      return localStorage.getItem(DOWNLOADS_GUIDE_KEY) !== '1';
    } catch {
      return false;
    }
  });
  const [shareOpen, setShareOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminInitialTab, setAdminInitialTab] = useState<AdminTab>('firmwares');
  const [currentUser, setCurrentUser] = useState<CloudUser | null>(null);
  const [isCloudOffline, setIsCloudOffline] = useState(false);
  const [editingSlotIdx, setEditingSlotIdx] = useState<number | null>(null);
  const [editingFontIdx, setEditingFontIdx] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const device = useDeviceSession();

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  };

  const dismissDownloadsGuide = () => {
    setShowDownloadsGuide(false);
    try {
      localStorage.setItem(DOWNLOADS_GUIDE_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  const refreshCommunity = async () => {
    try {
      const items = await httpCloudProvider.listCommunityItems();
      setCommunityItems(items);
      setIsCloudOffline(false);
    } catch {
      const fallback = await mockCloudProvider.listCommunityItems();
      setCommunityItems(fallback);
      setIsCloudOffline(true);
    }
  };

  const refreshFirmwares = async (boardId: string) => {
    const items = await httpCloudProvider.listFirmwares(boardId);
    setFirmwares(items);
  };

  // 每秒走时
  useEffect(() => {
    const id = window.setInterval(() => setTimeText(formatNowHhmmss()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // 初始化登录态与云端社区列表
  useEffect(() => {
    void httpCloudProvider.getCurrentUser().then((user) => {
      setCurrentUser(user);
      void refreshCommunity();
    });
  }, []);

  // 选中板卡后拉取对应固件清单
  useEffect(() => {
    if (!selectedBoard) {
      setFirmwares([]);
      return;
    }
    void refreshFirmwares(selectedBoard.boardId);
  }, [selectedBoard]);

  // 快捷键：/ 聚焦搜索，Escape 关闭弹窗
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDownloadsOpen(false);
        setShareOpen(false);
        setAuthOpen(false);
        setAdminOpen(false);
        setEditingSlotIdx(null);
        setEditingFontIdx(null);
      }
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.dataset.theme = next;
    localStorage.setItem('peekbit-theme', next);
  };

  const hydrateFromDevice = async () => {
    const readback = await device.readDeviceConfig();
    if (!readback) return;
    const {
      deviceSettings,
      minuteFacePlan,
      clockColorProfile,
      clockStyle,
      tagColorProfile,
      brightness,
      faceExt,
      persistTags,
    } = readback;
    if (
      !deviceSettings &&
      !minuteFacePlan &&
      !clockColorProfile &&
      !clockStyle &&
      !tagColorProfile &&
      !brightness &&
      !faceExt &&
      !persistTags
    ) {
      return;
    }

    if (deviceSettings) {
      setActiveFontSlot(Math.min(3, Math.max(0, deviceSettings.skin)));
    }

    setConfig((prev) => ({
      ...prev,
      skin: deviceSettings ? deviceSettings.skin : prev.skin,
      animation: deviceSettings ? deviceSettings.animation : prev.animation,
      savedOrientation: deviceSettings
        ? (deviceSettings.savedOrientation ? 1 : 0)
        : prev.savedOrientation,
      minuteFaceEnabled: deviceSettings
        ? deviceSettings.minuteFaceEnabled
        : prev.minuteFaceEnabled,
      minuteTriggerSecond: deviceSettings
        ? deviceSettings.minuteTriggerSecond
        : prev.minuteTriggerSecond,
      durationSeconds: deviceSettings
        ? deviceSettings.durationSeconds
        : prev.durationSeconds,
      minuteFacePlan: minuteFacePlan
        ? minuteFacePlan.ids.length > 0
          ? minuteFacePlan.ids
          : [FACE_WIRE_AUTO]
        : prev.minuteFacePlan,
      defaultColorHex: clockColorProfile
        ? clockColorProfile.defaultHex
        : deviceSettings
          ? deviceSettings.colorHex
          : prev.defaultColorHex,
      clockColors: clockColorProfile
        ? clockColorProfile.entries.map((e) => ({
            mode: e.mode,
            topHex: e.topHex,
            bottomHex: e.bottomHex,
          }))
        : prev.clockColors,
      cardEnabled: clockStyle ? clockStyle.cardEnabled : prev.cardEnabled,
      cardBgHex: clockStyle ? clockStyle.cardBgHex : prev.cardBgHex,
      tagColors: tagColorProfile
        ? prev.tagColors.map((t, i) => ({
            ...t,
            mode: tagColorProfile.entries[i].mode,
            bgHex: tagColorProfile.entries[i].bgHex,
            fgHex: tagColorProfile.entries[i].fgHex,
          }))
        : prev.tagColors,
      defaultBrightness: brightness
        ? brightness.defaultBrightness
        : prev.defaultBrightness,
      nightBrightness: brightness
        ? brightness.nightBrightness
        : prev.nightBrightness,
      nightStartHour: brightness
        ? brightness.nightStartHour
        : prev.nightStartHour,
      nightEndHour: brightness ? brightness.nightEndHour : prev.nightEndHour,
      offlineDimSupported: brightness
        ? brightness.offlineDimSupported
        : prev.offlineDimSupported,
      offlineDimEnabled: brightness
        ? brightness.offlineDimEnabled
        : prev.offlineDimEnabled,
      offlineDimBrightness: brightness
        ? brightness.offlineDimBrightness
        : prev.offlineDimBrightness,
      offlineDimDelaySec: brightness
        ? brightness.offlineDimDelaySec
        : prev.offlineDimDelaySec,
      faceFgHex: faceExt ? faceExt.faceFgHex : prev.faceFgHex,
      faceEyeHex: faceExt ? faceExt.faceEyeHex : prev.faceEyeHex,
      faceBadgeHex: faceExt ? faceExt.faceBadgeHex : prev.faceBadgeHex,
      badgeVisible: faceExt ? faceExt.badgeVisible : prev.badgeVisible,
      badgePos: faceExt
        ? (Math.min(3, Math.max(0, faceExt.badgePos)) as 0 | 1 | 2 | 3)
        : prev.badgePos,
      startupBeep: faceExt ? faceExt.startupBeep : prev.startupBeep,
      homeTags: persistTags
        ? [
            ...(persistTags.offlineLocalMask & 1 ? [1] : []),
            ...(persistTags.offlineLocalMask & 2 ? [2] : []),
            ...(persistTags.offlineLocalMask & 4 ? [3] : []),
            ...persistTags.slots.filter((s) => s.enabled).map((s) => s.tagId),
          ].slice(0, 5)
        : prev.homeTags,
      persistTags: persistTags
        ? [
            {
              slotIndex: 0,
              tagId: 14,
              enabled: persistTags.slots[0].enabled,
              bgHex: persistTags.slots[0].bgHex,
              fgHex: persistTags.slots[0].fgHex,
              text: persistTags.slots[0].text,
            },
            {
              slotIndex: 1,
              tagId: 15,
              enabled: persistTags.slots[1].enabled,
              bgHex: persistTags.slots[1].bgHex,
              fgHex: persistTags.slots[1].fgHex,
              text: persistTags.slots[1].text,
            },
          ]
        : prev.persistTags,
    }));

    // 同时探测并回读 SFNT v2 双槽字库（命中 IndexedDB CRC 缓存时秒开）
    const fontInfo = await device.getFontResourceInfo();
    if (fontInfo) {
      deviceFontCrcsRef.current = [
        fontInfo.slots[0].available ? fontInfo.slots[0].crc32c : 0,
        fontInfo.slots[1].available ? fontInfo.slots[1].crc32c : 0,
      ];
      for (const s of fontInfo.slots) {
        if (!s.available || s.incompatible) continue;
        try {
          let bytes = await getCachedSfnt(s.crc32c);
          if (!bytes) {
            const readRes = await device.readFontSlot(s.slot);
            bytes = readRes.bytes;
            await putCachedSfnt(s.crc32c, bytes);
          }
          const rendered = renderSfntToDataUrls(bytes);
          const targetIdx = s.slot === 0 ? 2 : 3;
          setFontSlots((prev) =>
            prev.map((item, idx) =>
              idx === targetIdx
                ? {
                    builtin: false,
                    name: `设备字库 ${s.slot + 1}`,
                    ff: "'Chakra Petch'",
                    sfntBytes: bytes!,
                    crc32c: s.crc32c,
                    previewStripUrl: rendered.previewStripUrl,
                    glyphUrls: rendered.glyphUrls,
                  }
                : item,
            ),
          );
        } catch {
          // 单槽回读失败不影响主配置显示
        }
      }
    }

    // 同时探测并回读 SGPK v3 32 槽媒体包（命中 IndexedDB CRC 缓存时秒开）
    const mediaInfo = await device.getMediaResourceInfo();
    if (mediaInfo && mediaInfo.available && mediaInfo.bodyLength > 0) {
      deviceMediaCrcRef.current = mediaInfo.crc32c;
      try {
        let body = await getCachedSgpk(mediaInfo.crc32c);
        if (!body) {
          const readRes = await device.readMediaPack();
          body = readRes.body;
          await putCachedSgpk(mediaInfo.crc32c, body);
        }
        const decodedSlots = decodeSgpkV3(body);
        setMediaSlots(
          decodedSlots.map((s) => ({
            kind: 'sgpk',
            slotIndex: s.slotIndex,
            name: `设备槽 #${String(s.slotIndex + 1).padStart(2, '0')}`,
            fps: s.fps,
            paletteRgb565: s.paletteRgb565,
            frames: s.frames,
            previewUrls: renderSgpkSlotToUrls(s),
            encodedBytes: s.encodedBytes,
            gif: s.frames.length > 1,
          })),
        );
      } catch {
        // 媒体包回读失败不影响主配置显示
      }
    } else if (mediaInfo && !mediaInfo.available) {
      deviceMediaCrcRef.current = null;
      setMediaSlots([]);
    }

    // 同时查询 0x41 实机内置表情目录（供分钟播放列表选择器展示）
    const catalog = await device.getFaceCatalog();
    if (catalog && catalog.length > 0) {
      const builtins = catalog.filter(
        (item) => item.kind === 'builtin-face' || item.kind === 'builtin-icon',
      );
      if (builtins.length > 0) {
        setBuiltinFaces(builtins);
      }
    }

    showToast('已同步设备当前配置、字体与媒体素材');
  };

  const handleSelectBoard = async (board: BoardManifest) => {
    setSelectedBoard(board);
    const hs = await device.connect(true);
    if (hs?.detectedBoard && hs.detectedBoard.boardId !== board.boardId) {
      showToast(`检测到已连接设备为 ${hs.detectedBoard.displayName}，已自动切换`);
      setSelectedBoard(hs.detectedBoard);
    }
    if (hs && !hs.isBootloader) {
      await hydrateFromDevice();
    }
  };

  const handleReconnectSerial = async () => {
    const hs = await device.connect(false);
    if (hs && !hs.isBootloader) {
      await hydrateFromDevice();
    }
  };

  const handleBack = () => {
    setSelectedBoard(null);
  };

  const handleFlashLocalUfs2 = async (file: File) => {
    try {
      const warnings = await device.flashLocalUfs2(file, selectedBoard ?? undefined);
      showToast(
        warnings.length > 0
          ? `固件更新完成（提示：${warnings[0]}）`
          : '固件更新完成，设备正在重启！',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : '固件更新失败');
    }
  };

  const handleFlashOnlineFirmware = async (fw: FirmwareCatalogItem) => {
    if (!fw.directDownloadPath && !fw.downloadUrl) {
      showToast(`固件 ${fw.name} (${fw.version}) 暂未开放下载，请稍后再试`);
      return;
    }
    try {
      showToast(`正在下载 ${fw.name} (${fw.version})…`);
      const bytes = await httpCloudProvider.downloadFirmwareBytes(fw);
      const fileName = `${fw.firmwareId ?? fw.id}-${fw.version}.ufs2`;
      const file = new File([new Uint8Array(bytes)], fileName, {
        type: 'application/octet-stream',
      });
      await handleFlashLocalUfs2(file);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '在线固件下载失败');
    }
  };

  /**
   * 统一「一键写入」：按 CRC32C 智能增量同步已修改的自定义字库、SGPK v3 媒体包与全部显示配置
   */
  const handleSyncToDevice = async () => {
    setSyncing(true);
    const updatedParts: string[] = [];
    try {
      // 1. 增量同步自定义字库槽 0 / 槽 1
      for (const hwSlot of [0, 1] as const) {
        const slotItem = fontSlots[hwSlot + 2];
        if (
          slotItem?.sfntBytes &&
          slotItem.crc32c &&
          slotItem.crc32c !== deviceFontCrcsRef.current[hwSlot]
        ) {
          setSyncStatusText(`字库${hwSlot + 1} 0%`);
          const res = await device.writeFontSlot(hwSlot, slotItem.sfntBytes, (pct) => {
            setSyncStatusText(`字库${hwSlot + 1} ${pct}%`);
          });
          deviceFontCrcsRef.current[hwSlot] = res.crc32c;
          await putCachedSfnt(res.crc32c, slotItem.sfntBytes);
          updatedParts.push(`字库槽${hwSlot + 1}`);
        }
      }

      // 2. 增量同步 SGPK v3 32 槽媒体包
      const sgpkInputs: SgpkSlotInput[] = [];
      mediaSlots.forEach((slot, idx) => {
        if (slot.kind === 'sgpk' && slot.paletteRgb565 && slot.frames && slot.frames.length > 0) {
          sgpkInputs.push({
            slotIndex: idx,
            fps: slot.fps ?? 0,
            paletteRgb565: slot.paletteRgb565,
            frames: slot.frames,
          });
        }
      });

      if (sgpkInputs.length > 0) {
        const encoded = encodeSgpkV3(sgpkInputs);
        if (encoded.crc32c !== deviceMediaCrcRef.current) {
          setSyncStatusText('媒体 0%');
          const res = await device.writeMediaPack(encoded.body, (pct) => {
            setSyncStatusText(`媒体 ${pct}%`);
          });
          deviceMediaCrcRef.current = res.crc32c;
          await putCachedSgpk(res.crc32c, encoded.body);
          updatedParts.push(`媒体包(${res.info.slotCount}槽)`);
        }
      } else if (deviceMediaCrcRef.current !== null) {
        setSyncStatusText('清空媒体…');
        await device.clearMediaPack();
        deviceMediaCrcRef.current = null;
        updatedParts.push('已清空媒体包');
      }

      // 3. 写入全部语义显示配置（含 0x3A 持久化分钟播放列表，携带最新 SGPK CRC）
      for (let i = 0; i < config.persistTags.length; i++) {
        const pt = config.persistTags[i];
        if (pt.enabled && config.homeTags.includes(pt.tagId) && pt.text) {
          const err = validateCustomTextByCharset(
            pt.text,
            device.state.fontCharset,
            'label',
            40,
          );
          if (err) {
            throw new Error(`离线自定义标签 #${i + 1} 不合法：${err}`);
          }
        }
      }
      setSyncStatusText('写入配置…');
      const validCustomSlots = new Set(sgpkInputs.map((s) => s.slotIndex));
      const sanitizedMinutePlan = config.minuteFacePlan.filter((id) => {
        if (!isCustomFaceWireId(id)) return true;
        const slotIdx = customSlotIndexFromWireId(id);
        return slotIdx !== null && validCustomSlots.has(slotIdx);
      });
      const hwFontSlot = activeFontSlot >= 2 ? ((activeFontSlot - 2) as 0 | 1) : null;
      const hwFontCrc =
        hwFontSlot !== null
          ? deviceFontCrcsRef.current[hwFontSlot] || fontSlots[activeFontSlot]?.crc32c || 0
          : 0;
      const effectiveSkin = hwFontSlot !== null && hwFontCrc === 0 ? 0 : activeFontSlot;
      if (effectiveSkin !== activeFontSlot) {
        setActiveFontSlot(0);
        setConfig((prev) => ({ ...prev, skin: 0, fontA: "'Chakra Petch'" }));
      }
      await device.syncAppearance({
        skin: effectiveSkin,
        homeTags: config.homeTags,
        minuteFaceEnabled: config.minuteFaceEnabled,
        minuteTriggerSecond: config.minuteTriggerSecond,
        defaultColorHex: config.defaultColorHex,
        animation: config.animation,
        savedOrientation: config.savedOrientation,
        durationSeconds: config.durationSeconds,
        fontCrc: effectiveSkin >= 2 ? hwFontCrc : 0,
        minuteFacePlan:
          sanitizedMinutePlan.length > 0 ? sanitizedMinutePlan : [FACE_WIRE_AUTO],
        facePackCrc: deviceMediaCrcRef.current ?? 0,
        clockColors: config.clockColors,
        cardEnabled: config.cardEnabled,
        cardBgHex: config.cardBgHex,
        tagColors: config.tagColors.map((t) => ({
          mode: t.mode,
          bgHex: t.bgHex,
          fgHex: t.fgHex,
        })),
        defaultBrightness: config.defaultBrightness,
        nightBrightness: config.nightBrightness,
        nightStartHour: config.nightStartHour,
        nightEndHour: config.nightEndHour,
        offlineDimSupported: config.offlineDimSupported,
        offlineDimEnabled: config.offlineDimEnabled,
        offlineDimBrightness: config.offlineDimBrightness,
        offlineDimDelaySec: Math.max(
          10,
          Math.min(3600, Math.round(config.offlineDimDelaySec || 30)),
        ),
        faceFgHex: config.faceFgHex,
        faceEyeHex: config.faceEyeHex,
        faceBadgeHex: config.faceBadgeHex,
        badgeVisible: config.badgeVisible,
        badgePos: config.badgePos,
        startupBeep: config.startupBeep,
        offlineLocalMask:
          (config.homeTags.includes(1) ? 1 : 0) |
          (config.homeTags.includes(2) ? 2 : 0) |
          (config.homeTags.includes(3) ? 4 : 0),
        persistTags: config.persistTags.map((pt) => ({
          enabled: pt.enabled && config.homeTags.includes(pt.tagId),
          bgHex: pt.bgHex,
          fgHex: pt.fgHex,
          text: pt.text,
        })),
      });
      updatedParts.push('显示配置');

      showToast(`一键写入完成（已同步：${updatedParts.join(' + ')}）`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '写入设备失败');
    } finally {
      setSyncing(false);
      setSyncStatusText(null);
    }
  };

  const handleSaveConfig = (title?: string, description?: string) => {
    const board = selectedBoard ?? BoardRegistry.requireById('bar-279');
    const pkg = buildPbThemeV1({
      title: title ?? `PeekBit_${board.boardId}_配置`,
      description,
      board,
      firmwareId: device.state.handshake?.detectedFirmwareId,
      config,
      fontSlots,
      mediaSlots,
      includeEditableSources: true,
    });
    downloadPbThemeV1(pkg);
    const rawCount =
      (pkg.editableProject?.fonts?.length ?? 0) + (pkg.editableProject?.media?.length ?? 0);
    showToast(
      rawCount > 0
        ? `已保存主题文件：${pkg.title}.pbtheme（含 ${rawCount} 项可编辑素材）`
        : `已保存主题文件：${pkg.title}.pbtheme`,
    );
  };

  const handleImportConfig = async (file: File) => {
    try {
      const text = await file.text();
      const loaded = parsePbThemeV1(text);
      setConfig(loaded.config);
      setActiveFontSlot(loaded.config.skin);
      if (loaded.fontSlots) setFontSlots(loaded.fontSlots);
      if (loaded.mediaSlots) setMediaSlots(loaded.mediaSlots);
      showToast(
        loaded.editableSourceCount > 0
          ? `已导入「${loaded.pkg.title}」（含 ${loaded.editableSourceCount} 项可编辑素材），调整后可一键写入设备`
          : `已导入「${loaded.pkg.title}」，调整后可一键写入设备`,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : '导入 .pbtheme 失败');
    }
  };

  const handleToggleCommunityLike = async (item: CommunityPlaceholderItem) => {
    if (!item.directPayloadPath) {
      showToast('离线示例作品不支持云端点赞');
      return;
    }
    if (!currentUser) {
      setAuthOpen(true);
      showToast('请先登录后再点赞');
      return;
    }
    try {
      const res = await httpCloudProvider.toggleLike(item.id);
      setCommunityItems((prev) =>
        prev.map((it) =>
          it.id === item.id
            ? { ...it, likes: res.likesCount, likedByMe: res.liked }
            : it,
        ),
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : '点赞失败');
    }
  };

  const handleDeleteCommunityItem = async (item: CommunityPlaceholderItem) => {
    try {
      await httpCloudProvider.deleteCommunityItem(item.id);
      setCommunityItems((prev) => prev.filter((it) => it.id !== item.id));
      showToast(`已删除作品「${item.title}」`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '删除作品失败');
    }
  };

  const handlePublishCommunity = async (payload: PublishCommunityPayload) => {
    const board = selectedBoard ?? BoardRegistry.requireById('bar-279');
    if (payload.type === 'font') {
      const slot = fontSlots[payload.fontSlotIdx];
      if (!slot?.sfntBytes || slot.sfntBytes.length !== SFNT_TOTAL_BYTES) {
        showToast('所选自定义字体槽位为空，请先制作或导入字体');
        throw new Error('缺少自定义字体');
      }
      await httpCloudProvider.publishCommunityBinary({
        type: 'font',
        title: payload.title,
        desc: payload.desc,
        boardScope: payload.boardScope,
        appScope: payload.appScope,
        bytes: slot.sfntBytes,
        fileName: `${slot.name || 'font'}.sfnt`,
        meta: { fontName: slot.name || payload.title },
      });
    } else if (payload.type === 'gif') {
      const sgpkInputs: SgpkSlotInput[] = [];
      mediaSlots.forEach((slot, idx) => {
        if (slot.kind === 'sgpk' && slot.paletteRgb565 && slot.frames?.length) {
          sgpkInputs.push({
            slotIndex: idx,
            fps: slot.fps ?? 0,
            paletteRgb565: slot.paletteRgb565,
            frames: slot.frames,
          });
        }
      });
      if (sgpkInputs.length === 0) {
        showToast('当前没有可上传的图片或 GIF 素材');
        throw new Error('缺少媒体素材');
      }
      const encoded = encodeSgpkV3(sgpkInputs);
      await httpCloudProvider.publishCommunityBinary({
        type: 'gif',
        title: payload.title,
        desc: payload.desc,
        boardScope: payload.boardScope,
        appScope: payload.appScope,
        bytes: encoded.body,
        fileName: 'media-pack.sgpk',
      });
    } else if (payload.type === 'theme') {
      const pkg = buildPbThemeV1({
        title: payload.title,
        description: payload.desc,
        author: currentUser?.username,
        board,
        firmwareId: device.state.handshake?.detectedFirmwareId,
        config,
        fontSlots,
        mediaSlots,
      });
      const { facePack: _fp, fontPack: _f1, fontPack2: _f2, studioWorkspace: _sw, ...pureTheme } = pkg;
      await httpCloudProvider.publishCommunityJson({
        type: 'theme',
        title: payload.title,
        desc: payload.desc,
        boardScope: payload.boardScope,
        appScope: payload.appScope,
        payload: pureTheme,
      });
    } else {
      const pkg = buildPbThemeV1({
        title: payload.title,
        description: payload.desc,
        author: currentUser?.username,
        board,
        firmwareId: device.state.handshake?.detectedFirmwareId,
        config,
        fontSlots,
        mediaSlots,
      });
      await httpCloudProvider.publishCommunityJson({
        type: 'pack',
        title: payload.title,
        desc: payload.desc,
        boardScope: payload.boardScope,
        appScope: payload.appScope,
        payload: pkg,
      });
    }

    await refreshCommunity();
    showToast(`「${payload.title}」已发布到社区`);
  };

  const recordCommunityDownload = (item: CommunityPlaceholderItem) => {
    if (!item.directPayloadPath) return;
    void httpCloudProvider
      .recordDownload(item.id)
      .then((r) =>
        setCommunityItems((prev) =>
          prev.map((it) =>
            it.id === item.id ? { ...it, downloads: r.downloadsCount } : it,
          ),
        ),
      )
      .catch(() => {});
  };

  const ensureBoardForItem = (item: CommunityPlaceholderItem) => {
    if (!selectedBoard) {
      const fallbackId = item.hw === 'mini-169' ? 'mini-169' : 'bar-279';
      setSelectedBoard(BoardRegistry.requireById(fallbackId));
    }
  };

  /**
   * 仅覆盖外观类配置（时钟配色与动画 + 表情与触发），
   * 严格保留本机系统设置（亮度/夜间/旋转180°/开机音效）、标签与 Agent 视觉。
   */
  const mergeAppearanceOnly = (
    prev: AppearanceConfig,
    incoming: AppearanceConfig,
  ): AppearanceConfig => ({
    ...prev,
    // 时钟配色与动画
    skin: incoming.skin,
    animation: incoming.animation,
    defaultColorHex: incoming.defaultColorHex,
    clockColors: incoming.clockColors,
    cardEnabled: incoming.cardEnabled,
    cardBgHex: incoming.cardBgHex,
    fontA: incoming.fontA,
    // 表情与触发（含播放列表）
    minuteFaceEnabled: incoming.minuteFaceEnabled,
    minuteTriggerSecond: incoming.minuteTriggerSecond,
    durationSeconds: incoming.durationSeconds,
    minuteFacePlan: incoming.minuteFacePlan,
    faceFgHex: incoming.faceFgHex,
    faceEyeHex: incoming.faceEyeHex,
    faceBadgeHex: incoming.faceBadgeHex,
    badgeVisible: incoming.badgeVisible,
    badgePos: incoming.badgePos,
  });

  const findFreeCustomFontSlot = (): 2 | 3 | null => {
    for (const idx of [2, 3] as const) {
      const s = fontSlots[idx];
      const occupied = Boolean(s?.sfntBytes || s?.previewStripUrl || s?.ff);
      if (!occupied) return idx;
    }
    return null;
  };

  const tryAppendMediaItems = (additions: MediaSlotItem[]): boolean => {
    if (additions.length === 0) return false;
    if (mediaSlots.length + additions.length > SGPK_MAX_SLOTS) {
      showToast(
        `媒体槽位不足（当前 ${mediaSlots.length}/${SGPK_MAX_SLOTS}），请先删除已有内容释放空间`,
      );
      return false;
    }

    const combined = [...mediaSlots, ...additions];
    const sgpkInputs: SgpkSlotInput[] = [];
    let totalFrames = 0;

    combined.forEach((slot, idx) => {
      if (slot.kind === 'sgpk' && slot.paletteRgb565 && slot.frames?.length) {
        totalFrames += slot.frames.length;
        sgpkInputs.push({
          slotIndex: idx,
          fps: slot.fps ?? 0,
          paletteRgb565: slot.paletteRgb565,
          frames: slot.frames,
        });
      }
    });

    if (totalFrames > SGPK_MAX_TOTAL_FRAMES) {
      showToast(
        `媒体总帧数超出上限（${totalFrames}/${SGPK_MAX_TOTAL_FRAMES} 帧），请先删除已有内容释放空间`,
      );
      return false;
    }

    if (sgpkInputs.length > 0) {
      try {
        const encoded = encodeSgpkV3(sgpkInputs);
        if (encoded.body.byteLength > SGPK_BODY_MAX_BYTES) {
          showToast(
            `媒体存储空间不足（上限 ${(SGPK_BODY_MAX_BYTES / 1024).toFixed(1)} KB），请先删除已有内容释放空间`,
          );
          return false;
        }
      } catch {
        showToast(
          `媒体存储空间不足（上限 ${(SGPK_BODY_MAX_BYTES / 1024).toFixed(1)} KB），请先删除已有内容释放空间`,
        );
        return false;
      }
    }

    setMediaSlots(
      combined.map((slot, idx) =>
        slot.kind === 'sgpk' ? { ...slot, slotIndex: idx } : slot,
      ),
    );
    return true;
  };

  const handleAppendCommunityFont = async (
    item: CommunityPlaceholderItem,
    font: ResolvedCommunityFont,
  ) => {
    ensureBoardForItem(item);
    const targetIdx = findFreeCustomFontSlot();
    if (targetIdx === null) {
      showToast('自定义字库槽已满（2/2），请先删除已有字体释放空间');
      return;
    }

    recordCommunityDownload(item);

    if (font.sfntBytes && font.sfntBytes.length === SFNT_TOTAL_BYTES) {
      const crc = font.crc32c ?? computeSfntCrc32c(font.sfntBytes);
      const rendered =
        font.glyphUrls && font.previewStripUrl
          ? { glyphUrls: font.glyphUrls, previewStripUrl: font.previewStripUrl }
          : renderSfntToDataUrls(font.sfntBytes);
      await putCachedSfnt(crc, font.sfntBytes);
      setFontSlots((prev) =>
        prev.map((s, idx) =>
          idx === targetIdx
            ? {
                builtin: false,
                name: font.name || item.title,
                ff: `'Chakra Petch'`,
                sfntBytes: font.sfntBytes,
                crc32c: crc,
                previewStripUrl: rendered.previewStripUrl,
                glyphUrls: rendered.glyphUrls,
              }
            : s,
        ),
      );
      setActiveFontSlot(targetIdx);
      setConfig((prev) => ({ ...prev, skin: targetIdx }));
      showToast(
        `已将字体「${font.name || item.title}」添加到自定义槽 ${targetIdx - 1}，点击「一键写入」即可同步到设备`,
      );
      return;
    }

    const ff = font.fontFamily || "'Chakra Petch'";
    const fontName = (font.name || ff.replace(/'/g, '')).trim();
    setFontSlots((prev) =>
      prev.map((s, idx) =>
        idx === targetIdx ? { builtin: false, name: fontName, ff } : s,
      ),
    );
    setActiveFontSlot(targetIdx);
    setConfig((prev) => ({ ...prev, skin: targetIdx, fontA: ff }));
    showToast(
      `已将字体「${fontName}」添加到自定义槽 ${targetIdx - 1}，点击「一键写入」即可同步到设备`,
    );
  };

  const handleAppendCommunityMedia = (
    item: CommunityPlaceholderItem,
    media: ResolvedCommunityMedia,
  ) => {
    ensureBoardForItem(item);
    const slotItem: MediaSlotItem =
      media.paletteRgb565 && media.frames && media.frames.length > 0
        ? {
            kind: 'sgpk',
            slotIndex: mediaSlots.length,
            name: media.name || `素材 #${mediaSlots.length + 1}`,
            fps: media.fps,
            paletteRgb565: media.paletteRgb565,
            frames: media.frames,
            previewUrls: media.previewUrls,
            encodedBytes: media.encodedBytes,
            gif: media.isGif,
          }
        : {
            kind: 'spr',
            sprite: media.sprite ?? 'ghost',
            gif: media.isGif,
          };

    if (!tryAppendMediaItems([slotItem])) return;
    recordCommunityDownload(item);
    showToast(
      `已添加 1 个${media.isGif ? ' GIF ' : '图片'}到媒体槽 #${String(mediaSlots.length + 1).padStart(2, '0')}，点击「一键写入」即可同步到设备`,
    );
  };

  const handleLoadCommunityItem = async (
    item: CommunityPlaceholderItem,
    resolved?: ResolvedCommunityPayload,
  ) => {
    ensureBoardForItem(item);

    // 单独发布的字体：走增量追加 + 满槽校验
    if (item.type === 'font') {
      if (resolved?.customFonts[0]) {
        await handleAppendCommunityFont(item, resolved.customFonts[0]);
        return;
      }
      if (item.directPayloadPath) {
        const targetIdx = findFreeCustomFontSlot();
        if (targetIdx === null) {
          showToast('自定义字库槽已满（2/2），请先删除已有字体释放空间');
          return;
        }
        try {
          const bytes = await httpCloudProvider.fetchCommunityPayloadBytes(item);
          if (bytes.length !== SFNT_TOTAL_BYTES) {
            throw new Error('字体文件损坏或格式不兼容');
          }
          const crc = computeSfntCrc32c(bytes);
          const rendered = renderSfntToDataUrls(bytes);
          await handleAppendCommunityFont(item, {
            slotIndex: 0,
            name: item.fontFamily || item.title,
            sfntBytes: bytes,
            crc32c: crc,
            glyphUrls: rendered.glyphUrls,
            previewStripUrl: rendered.previewStripUrl,
          });
        } catch (err) {
          showToast(err instanceof Error ? err.message : '拉取云端字库失败');
        }
        return;
      }
      if (item.fontFamily) {
        await handleAppendCommunityFont(item, {
          slotIndex: 0,
          name: item.title,
          fontFamily: item.fontFamily,
          fontGradient: item.fontGradient,
        });
      }
      return;
    }

    // 单独发布的图片/GIF：走增量追加 + 槽位/帧数/容量校验
    if (item.type === 'gif') {
      if (resolved && resolved.mediaItems.length > 0) {
        const additions: MediaSlotItem[] = resolved.mediaItems.map((m, i) =>
          m.paletteRgb565 && m.frames?.length
            ? {
                kind: 'sgpk',
                slotIndex: mediaSlots.length + i,
                name: `${item.title} #${i + 1}`,
                fps: m.fps,
                paletteRgb565: m.paletteRgb565,
                frames: m.frames,
                previewUrls: m.previewUrls,
                encodedBytes: m.encodedBytes,
                gif: m.isGif,
              }
            : {
                kind: 'spr',
                sprite: m.sprite ?? 'ghost',
                gif: m.isGif,
              },
        );
        if (!tryAppendMediaItems(additions)) return;
        recordCommunityDownload(item);
        showToast(
          `已将「${item.title}」中的 ${additions.length} 个素材添加到工作台，点击「一键写入」即可同步到设备`,
        );
        return;
      }
      if (item.directPayloadPath) {
        try {
          const body = await httpCloudProvider.fetchCommunityPayloadBytes(item);
          const decodedSlots = decodeSgpkV3(body);
          const additions: MediaSlotItem[] = decodedSlots.map((s) => ({
            kind: 'sgpk',
            slotIndex: s.slotIndex,
            name: `${item.title} #${s.slotIndex + 1}`,
            fps: s.fps,
            paletteRgb565: s.paletteRgb565,
            frames: s.frames,
            previewUrls: renderSgpkSlotToUrls(s),
            encodedBytes: s.encodedBytes,
            gif: s.frames.length > 1,
          }));
          if (!tryAppendMediaItems(additions)) return;
          recordCommunityDownload(item);
          showToast(
            `已将「${item.title}」中的 ${additions.length} 个素材添加到工作台，点击「一键写入」即可同步到设备`,
          );
        } catch (err) {
          showToast(err instanceof Error ? err.message : '拉取云端媒体失败');
        }
        return;
      }
      return;
    }

    // 配置类（theme / pack）：仅应用外观类配置（时钟配色与动画 + 表情与触发），并连同自带字体与媒体一并拉取
    try {
      let incomingConfig = resolved?.config;
      let incomingFonts = resolved?.customFonts ?? [];
      let incomingMedia = resolved?.mediaItems ?? [];

      if (item.directPayloadPath && !incomingConfig) {
        const jsonText = await httpCloudProvider.fetchCommunityPayloadText(item);
        const loaded = parsePbThemeV1(jsonText);
        incomingConfig = loaded.config;
        if (loaded.fontSlots) {
          const cf: ResolvedCommunityFont[] = [];
          const s2 = loaded.fontSlots[2];
          if (s2?.sfntBytes) {
            cf.push({
              slotIndex: 0,
              name: s2.name || '自定义字体 1',
              sfntBytes: s2.sfntBytes,
              crc32c: s2.crc32c,
              glyphUrls: s2.glyphUrls,
              previewStripUrl: s2.previewStripUrl,
            });
          }
          const s3 = loaded.fontSlots[3];
          if (s3?.sfntBytes) {
            cf.push({
              slotIndex: 1,
              name: s3.name || '自定义字体 2',
              sfntBytes: s3.sfntBytes,
              crc32c: s3.crc32c,
              glyphUrls: s3.glyphUrls,
              previewStripUrl: s3.previewStripUrl,
            });
          }
          incomingFonts = cf;
        }
        if (loaded.mediaSlots) {
          incomingMedia = loaded.mediaSlots
            .filter((m) => m.kind === 'sgpk' && m.frames?.length)
            .map((m, idx) => ({
              slotIndex: m.slotIndex ?? idx,
              name: m.name,
              fps: m.fps ?? 0,
              isGif: Boolean(m.gif || (m.frames && m.frames.length > 1)),
              previewUrls: m.previewUrls,
              paletteRgb565: m.paletteRgb565,
              frames: m.frames,
              encodedBytes: m.encodedBytes,
            }));
        }
      }

      recordCommunityDownload(item);

      if (incomingConfig) {
        setConfig((prev) => mergeAppearanceOnly(prev, incomingConfig!));
        setActiveFontSlot(incomingConfig.skin);
      }

      if (incomingFonts.length > 0) {
        for (const f of incomingFonts) {
          if (f.sfntBytes && f.crc32c !== undefined) {
            await putCachedSfnt(f.crc32c, f.sfntBytes);
          }
        }
        setFontSlots((prev) =>
          prev.map((slot, idx) => {
            if (idx !== 2 && idx !== 3) return slot;
            const target = incomingFonts.find((f) => f.slotIndex === idx - 2);
            if (!target) return slot;
            if (target.sfntBytes) {
              return {
                builtin: false,
                name: target.name || `自定义槽 ${idx - 1}`,
                ff: `'Chakra Petch'`,
                sfntBytes: target.sfntBytes,
                crc32c: target.crc32c,
                previewStripUrl: target.previewStripUrl,
                glyphUrls: target.glyphUrls,
              };
            }
            return {
              builtin: false,
              name: target.name || `自定义槽 ${idx - 1}`,
              ff: target.fontFamily || `'Chakra Petch'`,
            };
          }),
        );
      }

      if (incomingMedia.length > 0) {
        const nextMedia: MediaSlotItem[] = incomingMedia.map((m, idx) =>
          m.paletteRgb565 && m.frames?.length
            ? {
                kind: 'sgpk',
                slotIndex: m.slotIndex ?? idx,
                name: m.name || `槽位 #${String(idx + 1).padStart(2, '0')}`,
                fps: m.fps,
                paletteRgb565: m.paletteRgb565,
                frames: m.frames,
                previewUrls: m.previewUrls,
                encodedBytes: m.encodedBytes,
                gif: m.isGif,
              }
            : {
                kind: 'spr',
                sprite: m.sprite ?? 'ghost',
                gif: m.isGif,
              },
        );
        setMediaSlots(nextMedia);
      }

      showToast(
        `已应用「${item.title}」的外观${incomingFonts.length > 0 || incomingMedia.length > 0 ? '与素材' : ''}（保留当前系统设置与标签），点击「一键写入」同步到设备`,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : '拉取云端资源失败');
    }
  };

  const handlePreviewAgentOnDevice = async () => {
    try {
      const style = config.agentStyle;
      const charset = device.state.fontCharset;
      const capsFeatures = device.state.handshake?.caps?.features ?? 0;
      const supportsCustomTlv =
        (capsFeatures & UFW1_FEATURES.UTF8_CHARSET_AND_AGENT_CUSTOM) !== 0 &&
        (charset === null || charset.supported);

      if (supportsCustomTlv) {
        const titleErr = validateCustomTextByCharset(
          style.statusTitle,
          charset,
          'status',
          24,
        );
        if (titleErr) {
          throw new Error(`主状态字不合法：${titleErr}`);
        }
        if (style.customChips) {
          for (let i = 0; i < style.customChips.length; i++) {
            const chipErr = validateCustomTextByCharset(
              style.customChips[i].text,
              charset,
              'label',
              28,
            );
            if (chipErr) {
              throw new Error(`右侧胶囊 #${i + 1} 不合法：${chipErr}`);
            }
          }
        }
      }

      await device.previewAgentStatus({
        stateId: style.stateId ?? 1,
        sourceLabel: style.sourceLabel,
        dotHex: style.dotHex,
        chipBgHex: style.chipBgHex,
        chipFgHex: style.chipFgHex,
        barHex: style.barHex,
        textTopHex: style.textTopHex,
        textBottomHex: style.textBottomHex,
        customTitle: supportsCustomTlv ? style.statusTitle : undefined,
        customChips: supportsCustomTlv ? style.customChips : undefined,
      });
      showToast('已向设备推送 Agent 预览画面（持续 15 秒）');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '推送 Agent 预览失败');
    }
  };

  const handleClearAgentOnDevice = async () => {
    try {
      await device.clearAgentStatus();
      showToast('已退出设备 Agent 预览，恢复时钟界面');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '操作失败');
    }
  };

  const handleSyncTime = async (customDate?: Date) => {
    try {
      const target = customDate ?? new Date();
      await device.syncTime(target);
      const pad = (n: number) => String(n).padStart(2, '0');
      const formatted = `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())} ${pad(target.getHours())}:${pad(target.getMinutes())}:${pad(target.getSeconds())}`;
      showToast(
        customDate
          ? `已写入自定义时间：${formatted}`
          : `已同步当前系统时间：${formatted}`,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : '时间同步失败');
    }
  };

  const handleFactoryReset = async () => {
    try {
      await device.factoryReset();
      setConfig(buildDefaultAppearance());
      showToast('设备已恢复出厂默认设置（已保留自定义字库与媒体槽）');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '恢复默认失败');
    }
  };

  const handlePlayFaceWireId = async (wireId: number, label?: string) => {
    try {
      await device.playFaceWireId(wireId, 10000);
      showToast(
        label
          ? `已在设备预览「${label}」（持续 10 秒）`
          : '已在设备预览所选表情（持续 10 秒）',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : '设备预览失败');
    }
  };

  const handlePlayMediaSlot = async (slotIndex: number) => {
    try {
      await device.playMediaSlot(slotIndex);
      showToast(`已在设备播放槽位 #${String(slotIndex + 1).padStart(2, '0')}（持续 10 秒）`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '设备播放失败');
    }
  };

  const handleReorderMediaSlots = (fromIndex: number, toIndex: number) => {
    setMediaSlots((prev) => {
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= prev.length ||
        toIndex >= prev.length
      ) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next.map((item, idx) => ({ ...item, slotIndex: idx }));
    });
    // 同步重映射分钟播放列表里的自定义槽位 wire_id，防止换序后错位
    setConfig((prev) => ({
      ...prev,
      minuteFacePlan: prev.minuteFacePlan.map((id) => {
        const idx = customSlotIndexFromWireId(id);
        if (idx === null) return id;
        let nextIdx = idx;
        if (idx === fromIndex) {
          nextIdx = toIndex;
        } else if (fromIndex < toIndex && idx > fromIndex && idx <= toIndex) {
          nextIdx = idx - 1;
        } else if (fromIndex > toIndex && idx >= toIndex && idx < fromIndex) {
          nextIdx = idx + 1;
        }
        return customWireIdFromSlotIndex(nextIdx);
      }),
    }));
    showToast(
      `已将槽位 #${String(fromIndex + 1).padStart(2, '0')} 移至 #${String(toIndex + 1).padStart(2, '0')}，点「一键写入」生效`,
    );
  };

  const handleSelectFontSlot = (idx: number) => {
    const slot = fontSlots[idx];
    const hasContent = Boolean(slot.builtin || slot.previewStripUrl || slot.sfntBytes || slot.ff);
    if (hasContent) {
      setActiveFontSlot(idx);
      setConfig((prev) => ({
        ...prev,
        skin: idx,
        fontA: slot.ff || prev.fontA,
      }));
    } else {
      setEditingFontIdx(idx);
    }
  };

  const isConnected = device.state.status === 'connected';
  const topStatusText = !selectedBoard
    ? '未连接 · 点击下方硬件选择自己的设备'
    : isConnected
      ? `已连接 · ${BoardRegistry.getUiMeta(selectedBoard).shortName}`
      : `${BoardRegistry.getUiMeta(selectedBoard).shortName} · ${device.state.statusText}`;

  return (
    <div className="app-shell">
      {/* 顶栏 */}
      <header className="topbar">
        <div className="brand">
          <img className="logo" src="./logo.png" alt="PeekBit" draggable={false} />
          <div>
            <b>PeekBit</b>
          </div>
        </div>

        <div className="top-stats">
          <span className="chip">
            <i
              className={`dot${!selectedBoard ? '' : isConnected ? ' ok pulse' : ' warn'}`}
            />
            <span>{topStatusText}</span>
          </span>
        </div>

        <label className="search">
          <Search className="ic" />
          <input
            ref={searchInputRef}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜索主题、字体、GIF、作者…"
          />
          <kbd>/</kbd>
        </label>

        <div className="guide-anchor">
          <button
            className="btn accent-line"
            onClick={() => {
              dismissDownloadsGuide();
              setDownloadsOpen(true);
            }}
          >
            <Box className="ic" />
            资源下载
          </button>
          {showDownloadsGuide && (
            <div className="guide-bubble bottom" role="status">
              <span>可下载桌面客户端、外壳模型等文件</span>
              <button
                type="button"
                className="guide-close"
                aria-label="关闭提示"
                onClick={dismissDownloadsGuide}
              >
                <X style={{ width: 12, height: 12 }} />
              </button>
            </div>
          )}
        </div>

        <button
          className="btn icon"
          onClick={toggleTheme}
          title="切换亮 / 暗主题"
        >
          {theme === 'dark' ? <Sun className="ic" /> : <Moon className="ic" />}
        </button>

        {currentUser?.role === 'admin' && (
          <button
            className="btn sm"
            onClick={() => {
              setAdminInitialTab('firmwares');
              setAdminOpen(true);
            }}
            title="云端管理后台"
          >
            <ShieldCheck className="ic" />
            管理后台
          </button>
        )}

        {currentUser ? (
          <div className="me" style={{ gap: 8 }}>
            <i className="ava" style={{ ['--h' as string]: 24 }}>
              {currentUser.username[0]?.toUpperCase() ?? 'U'}
            </i>
            <span>{currentUser.username}</span>
            <button
              className="btn xs ghost"
              title="退出登录"
              onClick={() => {
                httpCloudProvider.logout();
                setCurrentUser(null);
                setAdminOpen(false);
                void refreshCommunity();
                showToast('已退出登录');
              }}
            >
              <LogOut style={{ width: 12, height: 12 }} />
            </button>
          </div>
        ) : (
          <button className="btn sm" onClick={() => setAuthOpen(true)}>
            <User className="ic" />
            登录 / 注册
          </button>
        )}
      </header>

      {/* 主工作区 */}
      <main className="workspace">
        <HardwarePanel
          selectedBoard={selectedBoard}
          timeText={timeText}
          firmwares={firmwares}
          session={device.state}
          onSelectBoard={(b) => void handleSelectBoard(b)}
          onBack={handleBack}
          onReconnectSerial={() => void handleReconnectSerial()}
          onConfirmBootPort={() => void device.confirmBootloaderPort()}
          onCancelBootPort={() => device.cancelBootloaderPort()}
          onExitBootloader={() => void device.exitBootloaderToApp(selectedBoard ?? undefined)}
          onFlashLocalUfs2={(f) => void handleFlashLocalUfs2(f)}
          onFirmwarePlaceholderClick={(fw) => void handleFlashOnlineFirmware(fw)}
        />

        <CommunityPanel
          items={communityItems}
          selectedBoard={selectedBoard}
          searchQuery={searchQuery}
          currentUser={currentUser}
          isOfflineFallback={isCloudOffline}
          onToggleLike={(item) => void handleToggleCommunityLike(item)}
          onDeleteItem={(item) => void handleDeleteCommunityItem(item)}
          onLoadItemToWorkspace={(item, resolved) =>
            void handleLoadCommunityItem(item, resolved)
          }
          onAppendCommunityMedia={(item, media) =>
            handleAppendCommunityMedia(item, media)
          }
          onAppendCommunityFont={(item, font) =>
            void handleAppendCommunityFont(item, font)
          }
        />
      </main>

      {/* 底部资源管理控制台 */}
      {selectedBoard && (
        <ResourceConsole
          board={selectedBoard}
          firmwareId={device.state.handshake?.detectedFirmwareId}
          features={device.state.handshake?.caps?.features}
          timeText={timeText}
          config={config}
          fontSlots={fontSlots}
          activeFontSlot={activeFontSlot}
          mediaSlots={mediaSlots}
          builtinFaces={builtinFaces}
          fontCharset={device.state.fontCharset}
          syncStatusText={syncStatusText}
          isConnected={isConnected}
          syncing={syncing}
          onChangeConfig={setConfig}
          onSelectFontSlot={handleSelectFontSlot}
          onEditFontSlot={(idx) => setEditingFontIdx(idx)}
          onOpenSlotEditor={(idx) => setEditingSlotIdx(idx)}
          onPlayFaceWireId={(wireId, label) => void handlePlayFaceWireId(wireId, label)}
          onPlayMediaSlot={(idx) => void handlePlayMediaSlot(idx)}
          onReorderMediaSlots={handleReorderMediaSlots}
          onPreviewBrightness={(pct) => void device.previewBrightness(pct)}
          onSyncToDevice={() => void handleSyncToDevice()}
          onSaveConfig={() => handleSaveConfig()}
          onImportConfig={(f) => void handleImportConfig(f)}
          onOpenShare={() => setShareOpen(true)}
          onPreviewAgentOnDevice={() => void handlePreviewAgentOnDevice()}
          onClearAgentOnDevice={() => void handleClearAgentOnDevice()}
          onSyncTime={handleSyncTime}
          onFactoryReset={() => void handleFactoryReset()}
          onPlayBuzzer={(r, s) => device.playBuzzer(r, s)}
          onStopBuzzer={() => device.stopBuzzer()}
        />
      )}

      {/* 弹窗 */}
      <DownloadsModal
        open={downloadsOpen}
        isAdmin={currentUser?.role === 'admin'}
        onClose={() => setDownloadsOpen(false)}
        onOpenAdminDownloads={() => {
          setAdminInitialTab('downloads');
          setAdminOpen(true);
        }}
      />

      {selectedBoard && (
        <ShareModal
          open={shareOpen}
          board={selectedBoard}
          firmwareAppId={
            device.state.handshake?.detectedFirmwareId
              ? FirmwareRegistry.getById(device.state.handshake.detectedFirmwareId)?.appId
              : undefined
          }
          currentUser={currentUser}
          config={config}
          fontSlots={fontSlots}
          mediaSlots={mediaSlots}
          timeText={timeText}
          onClose={() => setShareOpen(false)}
          onDownloadLocal={(t, d) => handleSaveConfig(t, d)}
          onRequestLogin={() => {
            setShareOpen(false);
            setAuthOpen(true);
            showToast('请先登录后再发布到社区');
          }}
          onPublishCloud={handlePublishCommunity}
        />
      )}

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={(user) => {
          setCurrentUser(user);
          void refreshCommunity();
          showToast(`欢迎回来，${user.username}`);
        }}
      />

      <AdminConsoleModal
        open={adminOpen}
        initialTab={adminInitialTab}
        onClose={() => setAdminOpen(false)}
        onChanged={() => {
          void refreshCommunity();
          if (selectedBoard) {
            void refreshFirmwares(selectedBoard.boardId);
          }
        }}
        onNotify={showToast}
      />

      {selectedBoard && editingSlotIdx !== null && (
        <SlotEditorModal
          open
          slotIndex={editingSlotIdx}
          slot={mediaSlots[editingSlotIdx]}
          isConnected={isConnected}
          board={selectedBoard}
          timeText={timeText}
          onClose={() => setEditingSlotIdx(null)}
          onSaveSlot={(idx, item) => {
            setMediaSlots((prev) => {
              const next = [...prev];
              if (idx < next.length) next[idx] = item;
              else if (next.length < 32) next.push(item);
              return next;
            });
          }}
          onClearSlot={(idx) => {
            setMediaSlots((prev) =>
              prev
                .filter((_, i) => i !== idx)
                .map((item, newIdx) => ({ ...item, slotIndex: newIdx })),
            );
            setConfig((prev) => {
              const remapped = prev.minuteFacePlan
                .map((id) => {
                  const sIdx = customSlotIndexFromWireId(id);
                  if (sIdx === null) return id;
                  if (sIdx === idx) return null;
                  return sIdx > idx ? customWireIdFromSlotIndex(sIdx - 1) : id;
                })
                .filter((v): v is number => v !== null);
              return {
                ...prev,
                minuteFacePlan: remapped.length > 0 ? remapped : [FACE_WIRE_AUTO],
              };
            });
          }}
          onPlayOnDevice={(idx) => void handlePlayMediaSlot(idx)}
        />
      )}

      {selectedBoard && editingFontIdx !== null && (
        <FontTunerModal
          open
          slotIndex={editingFontIdx}
          existingSlot={fontSlots[editingFontIdx]}
          isConnected={isConnected}
          board={selectedBoard}
          config={config}
          timeText={timeText}
          onClose={() => setEditingFontIdx(null)}
          onApplyLocal={(idx, item) => {
            setFontSlots((prev) => prev.map((s, i) => (i === idx ? item : s)));
            setActiveFontSlot(idx);
            setConfig((prev) => ({ ...prev, skin: idx, fontA: item.ff }));
            showToast(`已将「${item.name}」暂存到自定义槽 ${idx - 1}`);
          }}
          onWriteToDevice={async (idx, item, onProgress) => {
            if (!item.sfntBytes) return;
            const hwSlot = (idx === 3 ? 1 : 0) as 0 | 1;
            const res = await device.writeFontSlot(hwSlot, item.sfntBytes, onProgress);
            deviceFontCrcsRef.current[hwSlot] = res.crc32c;
            await putCachedSfnt(res.crc32c, item.sfntBytes);
            setFontSlots((prev) =>
              prev.map((s, i) => (i === idx ? { ...item, crc32c: res.crc32c } : s)),
            );
            setActiveFontSlot(idx);
            setConfig((prev) => ({ ...prev, skin: idx, fontA: item.ff }));
            showToast(`自定义字体 ${hwSlot + 1} 已写入设备`);
          }}
          onClearSlot={async (idx) => {
            const hwSlot = (idx === 3 ? 1 : 0) as 0 | 1;
            if (isConnected) {
              await device.clearFontSlot(hwSlot);
              deviceFontCrcsRef.current[hwSlot] = 0;
            }
            setFontSlots((prev) =>
              prev.map((s, i) =>
                i === idx ? { builtin: false, name: '', ff: '' } : s,
              ),
            );
            if (activeFontSlot === idx) {
              setActiveFontSlot(0);
              setConfig((prev) => ({ ...prev, skin: 0, fontA: "'Chakra Petch'" }));
            }
            showToast(`已清空自定义字库槽 ${hwSlot + 1}`);
          }}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
