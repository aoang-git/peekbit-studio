import { useEffect, useRef, useState, type WheelEvent } from 'react';
import {
  Bot,
  ChevronDown,
  ChevronUp,
  Download,
  FlaskConical,
  FolderOpen,
  Image as ImageIcon,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Share2,
  SlidersHorizontal,
  Zap,
} from 'lucide-react';
import {
  BoardRegistry,
  SGPK_BODY_MAX_BYTES,
  UFW1_FEATURES,
  type BoardManifest,
  type BuzzerStepInput,
  type FaceCatalogItem,
} from '@peekbit/protocol';
import { DeviceCase } from '@/components/DeviceCase';
import { PixelSprite } from '@/components/PixelSprite';
import { ScreenPreview } from '@/components/ScreenPreview';
import { FirmwarePanelRegistry } from '@/features/firmware-panels/registry';
import { BuzzerLabCard } from '@/features/sound-lab/BuzzerLabCard';
import type {
  AppearanceConfig,
  FontSlotItem,
  MediaSlotItem,
  PreviewScreenMode,
} from '@/types/workbench';

interface ResourceConsoleProps {
  board: BoardManifest;
  firmwareId?: string;
  features?: number;
  timeText: string;
  config: AppearanceConfig;
  fontSlots: FontSlotItem[];
  activeFontSlot: number;
  mediaSlots: MediaSlotItem[];
  builtinFaces: FaceCatalogItem[];
  syncStatusText: string | null;
  isConnected: boolean;
  syncing: boolean;
  onChangeConfig: (updater: (prev: AppearanceConfig) => AppearanceConfig) => void;
  onSelectFontSlot: (index: number) => void;
  onEditFontSlot: (index: number) => void;
  onOpenSlotEditor: (index: number) => void;
  onPlayFaceWireId: (wireId: number, label?: string) => void;
  onPlayMediaSlot: (index: number) => void;
  onReorderMediaSlots: (fromIndex: number, toIndex: number) => void;
  onPreviewBrightness: (percent: number) => void;
  onSyncToDevice: () => void;
  onSaveConfig: () => void;
  onImportConfig: (file: File) => void;
  onOpenShare: () => void;
  onPreviewAgentOnDevice: () => void;
  onClearAgentOnDevice: () => void;
  onFactoryReset: () => void;
  onPlayBuzzer: (repeat: number, steps: BuzzerStepInput[]) => Promise<void>;
  onStopBuzzer: () => Promise<void>;
}

const PREVIEW_TABS: Array<{ id: PreviewScreenMode; label: string }> = [
  { id: 'home', label: '主时钟' },
  { id: 'face', label: '带表情' },
  { id: 'agent', label: 'Agent' },
];

export function ResourceConsole({
  board,
  firmwareId,
  features,
  timeText,
  config,
  fontSlots,
  activeFontSlot,
  mediaSlots,
  builtinFaces,
  syncStatusText,
  isConnected,
  syncing,
  onChangeConfig,
  onSelectFontSlot,
  onEditFontSlot,
  onOpenSlotEditor,
  onPlayFaceWireId,
  onPlayMediaSlot,
  onReorderMediaSlots,
  onPreviewBrightness,
  onSyncToDevice,
  onSaveConfig,
  onImportConfig,
  onOpenShare,
  onPreviewAgentOnDevice,
  onClearAgentOnDevice,
  onFactoryReset,
  onPlayBuzzer,
  onStopBuzzer,
}: ResourceConsoleProps) {
  // 三段式展开：0=底栏收起，1=常用可保存配置抽屉，2=全屏调试实验室（含不可保存测试工具）
  const [drawerStage, setDrawerStage] = useState<0 | 1 | 2>(0);
  const [dragFromIdx, setDragFromIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const slotsRef = useRef<HTMLDivElement | null>(null);
  const moreWrapRef = useRef<HTMLDivElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const consoleRef = useRef<HTMLElement | null>(null);
  const [glowTracking, setGlowTracking] = useState(false);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const el = consoleRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;
      const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
      el.style.setProperty('--con-glow-x', `${x.toFixed(1)}px`);
      setGlowTracking(true);
    };
    const handlePointerLeave = () => {
      setGlowTracking(false);
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.documentElement.addEventListener('mouseleave', handlePointerLeave);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      document.documentElement.removeEventListener('mouseleave', handlePointerLeave);
    };
  }, []);

  const drawerOpen = drawerStage >= 1;
  const drawerFull = drawerStage === 2;

  const uiMeta = BoardRegistry.getUiMeta(board);
  const registered = FirmwarePanelRegistry.resolve(firmwareId, board.boardId);
  const activeFeatures =
    features ?? registered?.binding.defaultFeatures ?? UFW1_FEATURES.ALL_V2;
  const BoundConfigPanel = registered?.ConfigPanel ?? null;
  const hasBuzzer = (activeFeatures & UFW1_FEATURES.BUZZER) !== 0;
  const hasAgentV2 = (activeFeatures & UFW1_FEATURES.AGENT_GROUP_V2) !== 0;

  // 在第二层级向下滚动到底时，自动平滑进入第三层级全屏调试面板；在第三层级顶继续上滑则退回第二层级
  const handleMoreWheel = (e: WheelEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target) {
      let cur: HTMLElement | null = target;
      while (cur && cur !== moreWrapRef.current) {
        const overflowY = window.getComputedStyle(cur).overflowY;
        const scrollable =
          (overflowY === 'auto' || overflowY === 'scroll') &&
          cur.scrollHeight > cur.clientHeight + 2;
        if (scrollable) {
          const atBottom = cur.scrollTop + cur.clientHeight >= cur.scrollHeight - 2;
          const atTop = cur.scrollTop <= 2;
          if ((e.deltaY > 0 && !atBottom) || (e.deltaY < 0 && !atTop)) {
            return;
          }
        }
        cur = cur.parentElement;
      }
    }

    if (drawerStage === 1 && e.deltaY > 18) {
      setDrawerStage(2);
    } else if (
      drawerStage === 2 &&
      e.deltaY < -24 &&
      (moreWrapRef.current?.scrollTop ?? 0) <= 0
    ) {
      setDrawerStage(1);
    }
  };

  const hmText = `${timeText.slice(0, 2)}:${timeText.slice(2, 4)}`;
  const sgpkSlots = mediaSlots.filter((s) => s.kind === 'sgpk');
  const totalMediaBytes = sgpkSlots.reduce((acc, s) => acc + (s.encodedBytes ?? 0), 0);
  const totalMediaFrames = sgpkSlots.reduce((acc, s) => acc + (s.frames?.length ?? 0), 0);
  const usagePct = Math.min(100, Math.round((totalMediaBytes / SGPK_BODY_MAX_BYTES) * 100));

  return (
    <section
      ref={consoleRef}
      className={`console${drawerOpen ? ' open' : ''}${drawerFull ? ' full' : ''}${glowTracking ? ' tracking' : ''}`}
    >
      <span className="con-top-glow" aria-hidden="true" />
      <button
        type="button"
        className="con-handle"
        title={drawerStage === 0 ? '展开更多配置' : drawerStage === 1 ? '收起配置抽屉' : '退出全屏回到常用配置'}
        aria-label={drawerStage === 0 ? '展开更多配置' : '收起配置抽屉'}
        onClick={() =>
          setDrawerStage((prev) => (prev === 0 ? 1 : prev === 2 ? 1 : 0))
        }
      />
      <div className="con-bar">
        <div className="con-rail">
          <span className="eyebrow">03</span>
          <b>资源管理</b>
        </div>

        {/* 1:1 仿真外壳预览 + 3 界面切换（主时钟 / 带表情 / Agent） */}
        <div
          className="con-dev"
          style={{ flexDirection: 'column', gap: 6, padding: '6px 14px 6px 4px' }}
        >
          <div className="con-prev">
            <DeviceCase board={board} caseColor={uiMeta.defaultCaseColor}>
              <ScreenPreview
                board={board}
                timeText={timeText}
                config={config}
                customGlyphUrls={fontSlots[activeFontSlot]?.glyphUrls}
                applyBrightness
              />
            </DeviceCase>
          </div>
          <div className="seg" style={{ height: 22 }}>
            {PREVIEW_TABS.map((tab) => (
              <button
                key={tab.id}
                className={config.previewScreen === tab.id ? 'active' : ''}
                style={{ height: 20, padding: '0 8px', fontSize: 10.5 }}
                onClick={() =>
                  onChangeConfig((prev) => ({ ...prev, previewScreen: tab.id }))
                }
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* 4 槽字体（2 内置 + 2 SFNT v2 自定义） */}
        <div className="con-fonts">
          <div className="pair">
            {fontSlots.map((slot, idx) => {
              const active = idx === activeFontSlot;
              const hasContent = Boolean(slot.previewStripUrl || slot.sfntBytes || slot.ff);
              const showEditBadge = !slot.builtin && hasContent;
              return (
                <div
                  key={idx}
                  role="button"
                  tabIndex={0}
                  className={`font-slot${active ? ' active' : ''}${hasContent ? '' : ' empty'}`}
                  onClick={() => onSelectFontSlot(idx)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') onSelectFontSlot(idx);
                  }}
                  style={{ cursor: 'pointer' }}
                  title={
                    slot.builtin
                      ? `内置字体：${slot.name}`
                      : hasContent
                        ? `点击切换至 ${slot.name || `自定义槽 ${idx - 1}`}，点击右上角图标编辑`
                        : `点击打开自定义字库槽 ${idx - 1} 编辑器`
                  }
                >
                  {showEditBadge && (
                    <button
                      type="button"
                      title="编辑该自定义字体槽"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditFontSlot(idx);
                      }}
                      style={{
                        position: 'absolute',
                        top: 3,
                        right: 3,
                        width: 18,
                        height: 18,
                        borderRadius: 5,
                        background: 'var(--panel)',
                        border: '1px solid var(--line-2)',
                        color: 'var(--text-2)',
                        display: 'grid',
                        placeItems: 'center',
                        zIndex: 2,
                      }}
                    >
                      <Pencil style={{ width: 10, height: 10 }} />
                    </button>
                  )}
                  <span className="smpw">
                    {slot.previewStripUrl ? (
                      <img
                        src={slot.previewStripUrl}
                        alt={slot.name}
                        style={{
                          height: 18,
                          width: 'auto',
                          imageRendering: 'pixelated',
                          display: 'block',
                        }}
                      />
                    ) : slot.ff ? (
                      <span className="smp" style={{ fontFamily: slot.ff }}>
                        {hmText}
                      </span>
                    ) : (
                      <Plus style={{ width: 13, height: 13, opacity: 0.45 }} />
                    )}
                  </span>
                  <span className="nm">{slot.name || `自定义槽 ${idx - 1}`}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* 32 槽媒体区 */}
        <div className="con-slots">
          <div className="con-sub">
            <ImageIcon style={{ width: 14, height: 14 }} />
            图片 / GIF 槽位
            <em>{mediaSlots.length} / 32</em>
            {totalMediaFrames > 0 && <em>· {totalMediaFrames}/255 帧</em>}
            {registered && (
              <span className="chip mono" style={{ height: 19, fontSize: 10, padding: '0 7px' }}>
                {registered.binding.panelId}
              </span>
            )}
            <span className="right">
              <em>
                {(totalMediaBytes / 1024).toFixed(1)} / {(SGPK_BODY_MAX_BYTES / 1024).toFixed(0)} KB
              </em>
              <span className="meter">
                <i style={{ width: `${usagePct}%` }} />
              </span>
            </span>
          </div>
          <div
            ref={slotsRef}
            className="slots"
            onWheel={(e) => {
              if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && slotsRef.current) {
                e.preventDefault();
                slotsRef.current.scrollLeft += e.deltaY;
              }
            }}
          >
            {mediaSlots.map((slot, i) => {
              const isDragTarget = dragOverIdx === i && dragFromIdx !== null && dragFromIdx !== i;
              return (
                <div
                  key={i}
                  role="button"
                  tabIndex={0}
                  draggable
                  onDragStart={(e) => {
                    setDragFromIdx(i);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverIdx !== i) setDragOverIdx(i);
                  }}
                  onDragLeave={() => {
                    if (dragOverIdx === i) setDragOverIdx(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragFromIdx !== null && dragFromIdx !== i) {
                      onReorderMediaSlots(dragFromIdx, i);
                    }
                    setDragFromIdx(null);
                    setDragOverIdx(null);
                  }}
                  onDragEnd={() => {
                    setDragFromIdx(null);
                    setDragOverIdx(null);
                  }}
                  className={`slot${slot.kind === 'grad' ? ' grad' : ''}`}
                  style={{
                    padding: slot.kind === 'sgpk' ? 4 : undefined,
                    cursor: 'pointer',
                    opacity: dragFromIdx === i ? 0.45 : 1,
                    borderColor: isDragTarget ? 'var(--accent)' : undefined,
                    boxShadow: isDragTarget ? '0 0 0 2px var(--accent-soft)' : undefined,
                  }}
                  onClick={() => onOpenSlotEditor(i)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') onOpenSlotEditor(i);
                  }}
                  title={`槽位 #${String(i + 1).padStart(2, '0')}${slot.name ? ` · ${slot.name}` : ''}（拖拽可调整槽位顺序）`}
                >
                  <span className="no">{String(i + 1).padStart(2, '0')}</span>
                  {slot.kind === 'sgpk' && (
                    <button
                      type="button"
                      title={isConnected ? '在实机上播放此槽位（持续 10 秒）' : '请先连接实机'}
                      onClick={(e) => {
                        e.stopPropagation();
                        onPlayMediaSlot(i);
                      }}
                      style={{
                        position: 'absolute',
                        top: 3,
                        right: 3,
                        width: 18,
                        height: 18,
                        borderRadius: 5,
                        background: 'rgba(12, 14, 18, 0.78)',
                        border: '1px solid rgba(255, 255, 255, 0.22)',
                        color: '#fff',
                        display: 'grid',
                        placeItems: 'center',
                        zIndex: 2,
                      }}
                    >
                      <Play style={{ width: 9, height: 9, fill: 'currentColor' }} />
                    </button>
                  )}
                  {slot.kind === 'sgpk' && slot.previewUrls?.[0] ? (
                    <img
                      src={slot.previewUrls[0]}
                      alt={slot.name ?? `槽位 ${i + 1}`}
                      draggable={false}
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'contain',
                        imageRendering: 'pixelated',
                        borderRadius: 6,
                        display: 'block',
                      }}
                    />
                  ) : slot.kind === 'face' ? (
                    <div
                      className="face"
                      style={{ ['--face' as string]: slot.color ?? '#e7e7e8' }}
                    />
                  ) : slot.kind === 'grad' ? (
                    <i style={{ background: slot.gradient }} />
                  ) : slot.sprite ? (
                    <PixelSprite name={slot.sprite} override={slot.override} />
                  ) : null}
                  {slot.gif && <span className="gf">GIF</span>}
                </div>
              );
            })}
            {mediaSlots.length < 32 && (
              <button
                className="slot empty"
                onClick={() => onOpenSlotEditor(mediaSlots.length)}
                title="新增图片 / GIF 槽位"
              >
                <span className="no">
                  {String(mediaSlots.length + 1).padStart(2, '0')}
                </span>
                <Plus style={{ width: 20, height: 20, opacity: 0.6 }} />
              </button>
            )}
          </div>
        </div>

        {/* 三操作出口 + 更多配置 */}
        <div className="con-act">
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              className="btn sm"
              onClick={() => setDrawerStage((s) => (s === 0 ? 1 : 0))}
              style={{ flex: 1 }}
            >
              <SlidersHorizontal style={{ width: 13, height: 13 }} />
              {drawerFull ? '收起面板' : '更多配置'}
              <ChevronUp
                style={{
                  width: 13,
                  height: 13,
                  marginLeft: 'auto',
                  transform: drawerOpen ? 'rotate(180deg)' : 'none',
                  transition: 'transform 0.25s var(--ease)',
                }}
              />
            </button>
            <button
              className="btn sm primary"
              onClick={onSyncToDevice}
              disabled={syncing}
              title={
                isConnected
                  ? '智能增量写入：自动同步已修改的配置、字体与图片/GIF 媒体包'
                  : '未连接串口，点击将提示连接'
              }
            >
              <Zap style={{ width: 13, height: 13 }} />
              {syncing ? (syncStatusText ?? '写入中…') : '一键写入'}
            </button>
          </div>

          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn xs" onClick={onSaveConfig}>
              <Download style={{ width: 12, height: 12 }} />
              保存配置
            </button>
            <button
              className="btn xs"
              onClick={() => importInputRef.current?.click()}
            >
              <FolderOpen style={{ width: 12, height: 12 }} />
              导入
            </button>
            <button className="btn xs" onClick={onOpenShare}>
              <Share2 style={{ width: 12, height: 12 }} />
              分享配置
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept=".pbtheme,.json"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportConfig(file);
                e.target.value = '';
              }}
            />
          </div>
        </div>
      </div>

      {/* 第二层级（常用配置）+ 第三层级（全屏调试与实时测试面板） */}
      <div className="con-more">
        <div
          ref={moreWrapRef}
          className="con-more-wrap"
          onWheel={handleMoreWheel}
        >
          {BoundConfigPanel ? (
            <BoundConfigPanel
              features={activeFeatures}
              config={config}
              mediaSlots={mediaSlots}
              builtinFaces={builtinFaces}
              isConnected={isConnected}
              onChangeConfig={onChangeConfig}
              onPreviewBrightness={onPreviewBrightness}
              onPlayFaceWireId={onPlayFaceWireId}
              onFactoryReset={onFactoryReset}
            />
          ) : (
            <div style={{ padding: 20, textAlign: 'center' }} className="muted">
              当前硬件暂未绑定专属固件配置面板
            </div>
          )}

          {drawerStage === 1 && (
            <div
              className="con-stage-bar"
              role="button"
              tabIndex={0}
              onClick={() => setDrawerStage(2)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') setDrawerStage(2);
              }}
            >
              <ChevronDown style={{ width: 14, height: 14 }} />
              <span>向下滚动或点击展开全屏调试面板（蜂鸣器调音台 / Agent 视觉 0x60 TLV，不写 Flash）</span>
            </div>
          )}

          {drawerFull && (
            <div className="con-lab">
              <div className="con-lab-head">
                <h4>
                  <FlaskConical style={{ width: 14, height: 14, color: 'var(--accent)' }} />
                  实时调试与测试面板
                </h4>
                <span className="muted" style={{ fontSize: 11.5 }}>
                  此区域仅用于联机测试验证，不会持久化写入设备 Flash
                </span>
                <button
                  type="button"
                  className="btn xs ghost"
                  style={{ marginLeft: 'auto' }}
                  onClick={() => setDrawerStage(1)}
                >
                  <ChevronUp style={{ width: 12, height: 12 }} />
                  退回常用配置
                </button>
              </div>

              <div className="con-lab-grid">
                {hasBuzzer && (
                  <BuzzerLabCard
                    isConnected={isConnected}
                    onPlayOnDevice={onPlayBuzzer}
                    onStopOnDevice={onStopBuzzer}
                  />
                )}

                {hasAgentV2 && (
                  <div className="cfg">
                    <h5>
                      <Bot className="ic" />
                      Agent 视觉
                      <span className="muted">0x60 TLV · 联机生效</span>
                    </h5>

                    <div className="cfg-row">
                      <span className="lb">来源名</span>
                      <input
                        type="text"
                        maxLength={16}
                        value={config.agentStyle.sourceLabel}
                        style={{ flex: 1, height: 26 }}
                        onChange={(e) =>
                          onChangeConfig((prev) => ({
                            ...prev,
                            agentStyle: {
                              ...prev.agentStyle,
                              sourceLabel: e.target.value,
                            },
                          }))
                        }
                      />
                    </div>

                    <div className="cfg-row">
                      <span className="lb">圆点 / 条</span>
                      <input
                        type="color"
                        value={config.agentStyle.dotHex}
                        title="来源圆点色 (0x02)"
                        onChange={(e) =>
                          onChangeConfig((prev) => ({
                            ...prev,
                            agentStyle: {
                              ...prev.agentStyle,
                              dotHex: e.target.value,
                            },
                          }))
                        }
                      />
                      <input
                        type="color"
                        value={config.agentStyle.barHex}
                        title="状态提示条色 (0x04)"
                        onChange={(e) =>
                          onChangeConfig((prev) => ({
                            ...prev,
                            agentStyle: {
                              ...prev.agentStyle,
                              barHex: e.target.value,
                            },
                          }))
                        }
                      />
                      <span className="muted" style={{ fontSize: 10.5, marginLeft: 'auto' }}>
                        随态 TLV 下发，不写 Flash
                      </span>
                    </div>

                    <div className="cfg-row">
                      <span className="lb">胶囊底/字</span>
                      <input
                        type="color"
                        value={config.agentStyle.chipBgHex}
                        title="胶囊底色 (0x03)"
                        onChange={(e) =>
                          onChangeConfig((prev) => ({
                            ...prev,
                            agentStyle: {
                              ...prev.agentStyle,
                              chipBgHex: e.target.value,
                            },
                          }))
                        }
                      />
                      <input
                        type="color"
                        value={config.agentStyle.chipFgHex}
                        title="胶囊字色 (0x03)"
                        onChange={(e) =>
                          onChangeConfig((prev) => ({
                            ...prev,
                            agentStyle: {
                              ...prev.agentStyle,
                              chipFgHex: e.target.value,
                            },
                          }))
                        }
                      />
                    </div>

                    <div className="cfg-row">
                      <span className="lb">主字渐变</span>
                      <input
                        type="color"
                        value={config.agentStyle.textTopHex}
                        title="状态主字顶部色 (0x05)"
                        onChange={(e) =>
                          onChangeConfig((prev) => ({
                            ...prev,
                            agentStyle: {
                              ...prev.agentStyle,
                              textTopHex: e.target.value,
                            },
                          }))
                        }
                      />
                      <input
                        type="color"
                        value={config.agentStyle.textBottomHex}
                        title="状态主字底部色 (0x05)"
                        onChange={(e) =>
                          onChangeConfig((prev) => ({
                            ...prev,
                            agentStyle: {
                              ...prev.agentStyle,
                              textBottomHex: e.target.value,
                            },
                          }))
                        }
                      />
                    </div>

                    <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
                      <button
                        type="button"
                        className="btn xs primary"
                        style={{ flex: 1 }}
                        onClick={onPreviewAgentOnDevice}
                      >
                        <RefreshCw style={{ width: 11, height: 11 }} />
                        推实机预览
                      </button>
                      <button
                        type="button"
                        className="btn xs"
                        onClick={onClearAgentOnDevice}
                      >
                        恢复时钟
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
