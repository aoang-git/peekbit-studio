import { useEffect, useRef, useState } from 'react';
import { Box, Moon, Search, Sun } from 'lucide-react';
import { BoardRegistry, type BoardManifest } from '@peekbit/protocol';
import { CommunityPanel } from '@/features/community/CommunityPanel';
import { ResourceConsole } from '@/features/console/ResourceConsole';
import { HardwarePanel } from '@/features/hardware/HardwarePanel';
import {
  DownloadsModal,
  FontTunerModal,
  SlotEditorModal,
} from '@/features/modals/WorkbenchModals';
import { mockCloudProvider } from '@/services/cloud/mockProvider';
import type {
  CommunityPlaceholderItem,
  FirmwareCatalogItem,
} from '@/services/cloud/types';
import { useDeviceSession } from '@/services/device/useDeviceSession';
import {
  buildDefaultAppearance,
  parseTimeToMinutes,
  type AnimKind,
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

const ANIM_TO_ID: Record<AnimKind, number> = {
  none: 0,
  flip: 1,
  slide: 2,
  fade: 3,
  dissolve: 4,
};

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
  const [syncing, setSyncing] = useState(false);

  const [downloadsOpen, setDownloadsOpen] = useState(false);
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

  // 每秒走时
  useEffect(() => {
    const id = window.setInterval(() => setTimeText(formatNowHhmmss()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // 加载社区占位数据
  useEffect(() => {
    void mockCloudProvider.listCommunityItems().then(setCommunityItems);
  }, []);

  // 选中板卡后拉取对应固件清单
  useEffect(() => {
    if (!selectedBoard) {
      setFirmwares([]);
      return;
    }
    void mockCloudProvider.listFirmwares(selectedBoard.boardId).then(setFirmwares);
  }, [selectedBoard]);

  // 快捷键：/ 聚焦搜索，Escape 关闭弹窗
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDownloadsOpen(false);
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

  const handleSelectBoard = async (board: BoardManifest) => {
    setSelectedBoard(board);
    const hs = await device.connect();
    if (hs?.detectedBoard && hs.detectedBoard.boardId !== board.boardId) {
      showToast(`检测到已连接设备为 ${hs.detectedBoard.displayName}，已自动切换`);
      setSelectedBoard(hs.detectedBoard);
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
          ? `固件烧录完成（提示：${warnings[0]}）`
          : '固件烧录完成，设备正在重启！',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : '固件烧录失败');
    }
  };

  const handleSyncToDevice = async () => {
    setSyncing(true);
    try {
      await device.syncAppearance({
        cardEnabled: config.tile,
        cardBgHex: config.tb,
        animId: ANIM_TO_ID[config.anim],
        animDurationMs: config.dur,
        dayBrightness: config.bri,
        nightEnabled: config.nightAuto,
        nightBrightness: config.nbri,
        nightStartMinutes: parseTimeToMinutes(config.nightStart),
        nightEndMinutes: parseTimeToMinutes(config.nightEnd),
      });
      showToast('配置与时间已同步写入设备！');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '同步设备失败');
    } finally {
      setSyncing(false);
    }
  };

  const handleSelectFontSlot = (idx: number) => {
    const slot = fontSlots[idx];
    if (slot.builtin) {
      setActiveFontSlot(idx);
      setConfig((prev) => ({ ...prev, fontA: slot.ff }));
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
          <div className="logo" />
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

        <button
          className="btn accent-line"
          onClick={() => setDownloadsOpen(true)}
        >
          <Box className="ic" />
          资源下载
        </button>

        <button
          className="btn icon"
          onClick={toggleTheme}
          title="切换亮 / 暗主题"
        >
          {theme === 'dark' ? <Sun className="ic" /> : <Moon className="ic" />}
        </button>

        <div className="me">
          <i className="ava" style={{ ['--h' as string]: 24 }}>
            R
          </i>
          <span>renxi</span>
        </div>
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
          onReconnectSerial={() => void device.connect()}
          onConfirmBootPort={() => void device.confirmBootloaderPort()}
          onFlashLocalUfs2={(f) => void handleFlashLocalUfs2(f)}
          onFirmwarePlaceholderClick={(fw) =>
            showToast(`在线固件 ${fw.name} (${fw.version}) 下载源待接入，请先拖入本地 .ufs2 文件测试烧录`)
          }
        />

        <CommunityPanel
          items={communityItems}
          selectedBoard={selectedBoard}
          searchQuery={searchQuery}
          onPlaceholderAction={(title) =>
            showToast(`「${title}」为社区占位展示项，后续接入云端后开放下载与应用`)
          }
        />
      </main>

      {/* 底部资源管理控制台 */}
      {selectedBoard && (
        <ResourceConsole
          board={selectedBoard}
          timeText={timeText}
          config={config}
          fontSlots={fontSlots}
          activeFontSlot={activeFontSlot}
          mediaSlots={mediaSlots}
          isConnected={isConnected}
          syncing={syncing}
          onChangeConfig={setConfig}
          onSelectFontSlot={handleSelectFontSlot}
          onOpenSlotEditor={(idx) => setEditingSlotIdx(idx)}
          onPreviewBrightness={(pct) => void device.previewBrightness(pct)}
          onSyncToDevice={() => void handleSyncToDevice()}
        />
      )}

      {/* 弹窗 */}
      <DownloadsModal
        open={downloadsOpen}
        onClose={() => setDownloadsOpen(false)}
        onPlaceholderClick={showToast}
      />

      {selectedBoard && editingSlotIdx !== null && (
        <SlotEditorModal
          open
          slotIndex={editingSlotIdx}
          slot={mediaSlots[editingSlotIdx]}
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
            setMediaSlots((prev) => prev.filter((_, i) => i !== idx));
          }}
        />
      )}

      {selectedBoard && editingFontIdx !== null && (
        <FontTunerModal
          open
          slotIndex={editingFontIdx}
          currentFont={fontSlots[editingFontIdx]?.ff ?? ''}
          board={selectedBoard}
          config={config}
          timeText={timeText}
          onClose={() => setEditingFontIdx(null)}
          onApply={(idx, name, ff) => {
            setFontSlots((prev) =>
              prev.map((s, i) => (i === idx ? { builtin: false, name, ff } : s)),
            );
            setActiveFontSlot(idx);
            setConfig((prev) => ({ ...prev, fontA: ff }));
          }}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
