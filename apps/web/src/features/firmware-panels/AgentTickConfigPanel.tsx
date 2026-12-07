import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronDown,
  Clock,
  Image as ImageIcon,
  ListVideo,
  Palette,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
  Shapes,
  Shuffle,
  Smile,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import {
  BUILTIN_TAGS_FACTORY,
  FACE_WIRE_AUTO,
  FACE_WIRE_RANDOM,
  MINUTE_FACE_PLAN_MAX,
  UFW1_FEATURES,
  customSlotIndexFromWireId,
  customWireIdFromSlotIndex,
  type ClockColorMode,
  type DeviceFontCharsetInfo,
  type FaceCatalogItem,
} from '@peekbit/protocol';
import { BuiltinFaceCanvas } from '@/components/BuiltinFaceCanvas';
import { validateCustomTextByCharset } from '@/lib/fontCharset';
import {
  BADGE_POS_LABELS,
  CLOCK_ANIMATION_LABELS,
  type AppearanceConfig,
  type MediaSlotItem,
} from '@/types/workbench';

const DEMO_CLOCK_CHARS = ['1', '2', ':', '3', '4', ':', '5', '6'] as const;

const FACE_KEY_ZH: Record<string, string> = {
  idle: '待机',
  smile: '微笑',
  happy: '开心',
  angry: '生气',
  sad: '难过',
  cry: '哭泣',
  surprised: '惊讶',
  shocked: '震惊',
  curious: '好奇',
  investigate: '观察',
  thinking: '思考',
  waiting: '等待',
  listening: '倾听',
  streaming: '输出中',
  searching: '搜索',
  reading: '阅读',
  coding: '编码',
  running: '运行中',
  computing: '计算中',
  controlling: '控制中',
  blocked: '阻塞',
  finished: '已完成',
  failed: '失败',
  waking: '苏醒',
  excited: '兴奋',
  proud: '得意',
  playful: '调皮',
  shy: '害羞',
  yawn: '哈欠',
  sigh: '叹气',
  laughing: '大笑',
  sleep: '困倦',
  sleeping: '睡觉',
  blink: '眨眼',
  wink: '眨眼',
  love: '喜欢',
  confused: '疑惑',
  loading: '加载',
  working: '工作中',
  done: '完成',
  error: '异常',
  confirm: '确认',
};

function formatBuiltinFaceLabel(key: string): string {
  const lower = key.toLowerCase();
  return FACE_KEY_ZH[lower] ?? key;
}

function formatLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function parseLocalDateTimeInput(value: string): Date | null {
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const hour = Number(m[4]);
  const minute = Number(m[5]);
  const second = m[6] ? Number(m[6]) : 0;
  const parsed = new Date(year, month - 1, day, hour, minute, second);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export interface FirmwareConfigPanelProps {
  features: number;
  config: AppearanceConfig;
  mediaSlots: MediaSlotItem[];
  builtinFaces: FaceCatalogItem[];
  fontCharset?: DeviceFontCharsetInfo | null;
  isConnected: boolean;
  panelOpen?: boolean;
  onChangeConfig: (updater: (prev: AppearanceConfig) => AppearanceConfig) => void;
  onPreviewBrightness: (percent: number) => void;
  onPlayFaceWireId: (wireId: number, label?: string) => void;
  onSyncTime: (date?: Date) => Promise<void>;
  onFactoryReset: () => void;
}

/**
 * 绑定固件 AgentTick_NV3007_279_428x142_USB 的真实可修改配置面板。
 * 所有分组按 GET_CAPS.features 能力位门控，确保后续固件更新自然兼容。
 */
export function AgentTickConfigPanel({
  features,
  config,
  mediaSlots,
  builtinFaces,
  fontCharset = null,
  isConnected,
  panelOpen = true,
  onChangeConfig,
  onPreviewBrightness,
  onPlayFaceWireId,
  onSyncTime,
  onFactoryReset,
}: FirmwareConfigPanelProps) {
  const [selectedElement, setSelectedElement] = useState<number>(-1); // -1 = 全部元素统一设置
  const [confirmReset, setConfirmReset] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerTab, setPickerTab] = useState<'all' | 'face' | 'icon' | 'media'>('all');
  const [plDragFrom, setPlDragFrom] = useState<number | null>(null);
  const [plDragOver, setPlDragOver] = useState<number | null>(null);
  const [customTimeText, setCustomTimeText] = useState<string>(() =>
    formatLocalDateTimeInput(new Date()),
  );
  const [syncingTime, setSyncingTime] = useState(false);
  const [nightParamsOpen, setNightParamsOpen] = useState(false);
  const [offlineDimParamsOpen, setOfflineDimParamsOpen] = useState(false);

  useEffect(() => {
    if (!panelOpen) {
      setNightParamsOpen(false);
      setOfflineDimParamsOpen(false);
    }
  }, [panelOpen]);

  const handleSyncSystemTime = async () => {
    setSyncingTime(true);
    try {
      const now = new Date();
      setCustomTimeText(formatLocalDateTimeInput(now));
      await onSyncTime();
    } finally {
      setSyncingTime(false);
    }
  };

  const handleWriteCustomTime = async () => {
    const parsed = parseLocalDateTimeInput(customTimeText);
    if (!parsed) return;
    setSyncingTime(true);
    try {
      await onSyncTime(parsed);
    } finally {
      setSyncingTime(false);
    }
  };

  useEffect(() => {
    if (!pickerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPickerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pickerOpen]);

  const hasCard = (features & UFW1_FEATURES.CLOCK_CARD) !== 0;
  const hasTagColor = (features & UFW1_FEATURES.TAG_COLOR_PROFILE) !== 0;
  const hasBrightness = (features & UFW1_FEATURES.PWM_BRIGHTNESS) !== 0;
  const hasFaceExt = (features & UFW1_FEATURES.FACE_EXT_DOMAIN1) !== 0;
  const hasPersistTags = (features & UFW1_FEATURES.PERSIST_TAGS) !== 0;

  const plan =
    config.minuteFacePlan.length > 0 ? config.minuteFacePlan : [FACE_WIRE_AUTO];
  const isDefaultAuto = plan.length === 1 && (plan[0] >>> 0) === FACE_WIRE_AUTO;
  const sgpkMediaEntries = mediaSlots
    .map((slot, idx) => ({ slot, idx }))
    .filter(
      ({ slot }) =>
        slot.kind === 'sgpk' && slot.frames && slot.frames.length > 0,
    );
  const builtinMap = new Map(builtinFaces.map((f) => [f.wireId >>> 0, f]));
  const builtinFaceItems = builtinFaces.filter((f) => f.kind !== 'builtin-icon');
  const builtinIconItems = builtinFaces.filter((f) => f.kind === 'builtin-icon');

  const appendPlanItem = (wireId: number) => {
    const normalizedId = wireId >>> 0;
    onChangeConfig((prev) => {
      const cur =
        prev.minuteFacePlan.length > 0 ? prev.minuteFacePlan : [FACE_WIRE_AUTO];
      if (cur.length >= MINUTE_FACE_PLAN_MAX) return prev;
      const next = [...cur, normalizedId];
      if (next.length >= MINUTE_FACE_PLAN_MAX) {
        setPickerOpen(false);
      }
      return { ...prev, minuteFacePlan: next };
    });
  };

  const removePlanItem = (index: number) => {
    onChangeConfig((prev) => {
      const cur =
        prev.minuteFacePlan.length > 0 ? prev.minuteFacePlan : [FACE_WIRE_AUTO];
      const next = cur.filter((_, i) => i !== index);
      return {
        ...prev,
        minuteFacePlan: next.length > 0 ? next : [FACE_WIRE_AUTO],
      };
    });
  };

  const reorderPlanItem = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx) return;
    onChangeConfig((prev) => {
      const cur =
        prev.minuteFacePlan.length > 0 ? [...prev.minuteFacePlan] : [FACE_WIRE_AUTO];
      if (
        fromIdx < 0 ||
        toIdx < 0 ||
        fromIdx >= cur.length ||
        toIdx >= cur.length
      ) {
        return prev;
      }
      const [moved] = cur.splice(fromIdx, 1);
      cur.splice(toIdx, 0, moved);
      return { ...prev, minuteFacePlan: cur };
    });
  };

  const resetPlanToAuto = () => {
    onChangeConfig((prev) => ({ ...prev, minuteFacePlan: [FACE_WIRE_AUTO] }));
  };

  const activeEl =
    selectedElement >= 0
      ? config.clockColors[selectedElement]
      : config.clockColors[0];

  const updateClockElements = (
    patch: Partial<{ mode: ClockColorMode; topHex: string; bottomHex: string }>,
  ) => {
    onChangeConfig((prev) => ({
      ...prev,
      clockColors: prev.clockColors.map((entry, idx) =>
        selectedElement === -1 || selectedElement === idx
          ? { ...entry, ...patch }
          : entry,
      ),
    }));
  };

  const toggleHomeTag = (tagId: number) => {
    onChangeConfig((prev) => {
      const exists = prev.homeTags.includes(tagId);
      if (exists) {
        return { ...prev, homeTags: prev.homeTags.filter((id) => id !== tagId) };
      }
      if (prev.homeTags.length >= 5) return prev;
      return { ...prev, homeTags: [...prev.homeTags, tagId] };
    });
  };

  const nightEnabled = config.nightStartHour !== config.nightEndHour;

  return (
    <div className="con-more-in">
      {/* 1. 时钟配色、卡片与动画（0x3B/0x3C + 0x50/0x51 + 0x36） */}
      <div className="cfg">
        <h5>
          <Palette className="ic" />
          时钟配色与动画
        </h5>

        {/* 可点击时钟位选择器：固定高对比配色，不随颜色设定变色 */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '5px 6px',
            borderRadius: 10,
            background: 'var(--panel-3)',
            border: '1px solid var(--line-2)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 2, flex: 1, justifyContent: 'center' }}>
            {DEMO_CLOCK_CHARS.map((ch, idx) => {
              const isAllSelected = selectedElement === -1;
              const isSingleSelected = selectedElement === idx;
              const isColon = ch === ':';
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedElement(idx)}
                  title={`点击单独设置第 ${idx + 1} 位（${ch}）颜色`}
                  style={{
                    width: isColon ? 14 : 22,
                    height: 28,
                    borderRadius: 6,
                    display: 'grid',
                    placeItems: 'center',
                    fontFamily: 'var(--font-clock)',
                    fontWeight: 800,
                    fontSize: isColon ? 16 : 18,
                    lineHeight: 1,
                    color: isSingleSelected
                      ? '#fff'
                      : isAllSelected
                        ? 'var(--text)'
                        : 'var(--text-2)',
                    background: isSingleSelected
                      ? 'var(--accent)'
                      : isAllSelected
                        ? 'var(--accent-soft)'
                        : 'transparent',
                    border: isSingleSelected
                      ? '1px solid var(--accent)'
                      : isAllSelected
                        ? '1px solid color-mix(in srgb, var(--accent) 42%, transparent)'
                        : '1px solid transparent',
                    transition: '0.12s',
                  }}
                >
                  {ch}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className={`btn xs ${selectedElement === -1 ? 'primary' : ''}`}
            style={{ height: 24, padding: '0 8px', fontSize: 10.5, flex: 'none' }}
            onClick={() => setSelectedElement(-1)}
            title="同时选中全部 8 位统一配色"
          >
            全部
          </button>
        </div>

        {/* 选色盘：选色即自动切换为纯色/渐变，无需先切模式 */}
        <div className="cfg-row">
          <div className="seg">
            {(
              [
                [0, '默认'],
                [1, '纯色'],
                [2, '渐变'],
              ] as Array<[ClockColorMode, string]>
            ).map(([m, label]) => (
              <button
                key={m}
                className={activeEl.mode === m ? 'active' : ''}
                onClick={() => updateClockElements({ mode: m })}
              >
                {label}
              </button>
            ))}
          </div>
          <input
            type="color"
            title={activeEl.mode === 2 ? '顶部颜色' : '主颜色（选色自动应用到当前选中位）'}
            value={activeEl.mode === 0 ? config.defaultColorHex : activeEl.topHex}
            onChange={(e) => {
              const hex = e.target.value;
              if (activeEl.mode === 0) {
                updateClockElements({ mode: 1, topHex: hex, bottomHex: hex });
              } else if (activeEl.mode === 1) {
                updateClockElements({ topHex: hex, bottomHex: hex });
              } else {
                updateClockElements({ topHex: hex });
              }
            }}
          />
          {activeEl.mode === 2 && (
            <input
              type="color"
              title="底部渐变色"
              value={activeEl.bottomHex}
              onChange={(e) => {
                updateClockElements({ mode: 2, bottomHex: e.target.value });
              }}
            />
          )}
        </div>

        {hasCard && (
          <div className="cfg-row">
            <span className="lb">反显卡片</span>
            <input
              type="color"
              value={config.cardBgHex}
              onChange={(e) =>
                onChangeConfig((prev) => ({ ...prev, cardBgHex: e.target.value }))
              }
            />
            <label className="sw" style={{ marginLeft: 'auto' }}>
              <input
                type="checkbox"
                checked={config.cardEnabled}
                onChange={(e) =>
                  onChangeConfig((prev) => ({ ...prev, cardEnabled: e.target.checked }))
                }
              />
              <span />
            </label>
          </div>
        )}

        <div className="cfg-row">
          <span className="lb">切换动画</span>
          <select
            value={config.animation}
            style={{ flex: 1, height: 26 }}
            onChange={(e) =>
              onChangeConfig((prev) => ({ ...prev, animation: Number(e.target.value) }))
            }
          >
            {CLOCK_ANIMATION_LABELS.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        </div>

        {/* 设备校时（0x30 SET_TIME）：一键同步系统时间 / 自定义写入指定时间 */}
        <div className="cfg-sep" />
        <div className="cfg-row">
          <span className="lb">设备校时</span>
          <button
            type="button"
            className="btn xs ghost"
            style={{ flex: 1, justifyContent: 'center', height: 26 }}
            disabled={!isConnected || syncingTime}
            title={isConnected ? '将当前电脑时间同步到设备' : '请先连接设备'}
            onClick={() => void handleSyncSystemTime()}
          >
            <RefreshCw style={{ width: 12, height: 12 }} />
            {syncingTime ? '同步中...' : '同步系统时间'}
          </button>
        </div>
        <div className="cfg-row">
          <input
            type="datetime-local"
            step={1}
            min="2000-01-01T00:00:00"
            max="2099-12-31T23:59:59"
            className="cfg-dt"
            aria-label="自定义设备时间"
            value={customTimeText}
            onChange={(e) => setCustomTimeText(e.target.value)}
          />
          <button
            type="button"
            className="btn xs ghost"
            style={{ height: 26, flexShrink: 0, padding: '0 8px' }}
            disabled={!isConnected || syncingTime || !parseLocalDateTimeInput(customTimeText)}
            title={isConnected ? '将指定日期时间写入设备' : '请先连接设备'}
            onClick={() => void handleWriteCustomTime()}
          >
            <Clock style={{ width: 12, height: 12 }} />
            写入
          </button>
        </div>
      </div>

      {/* 2. 底部标签（仅本地日期/星期/农历 + 2 个离线自定义槽，外部监控标签由 peekbit-daemon 接管） */}
      <div className="cfg">
        <h5>
          <Tag className="ic" />
          底部标签
          <span className="muted">
            {config.homeTags.filter((id) => id <= 3 || id === 14 || id === 15).length}/5 启用
          </span>
        </h5>
        <div
          style={{
            display: 'grid',
            gap: 6,
            paddingRight: 2,
          }}
        >
          {config.tagColors
            .filter((tag) => tag.local)
            .map((tag) => {
              const enabled = config.homeTags.includes(tag.id);
              const factory = BUILTIN_TAGS_FACTORY.find((f) => f.id === tag.id);
              return (
                <div key={tag.id} className="cfg-row" style={{ minHeight: 26 }}>
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={() => toggleHomeTag(tag.id)}
                    title={enabled ? '点击取消显示' : '点击启用（最多 5 个）'}
                  />
                  <i
                    className="pill-demo"
                    style={{ background: tag.bgHex, color: tag.fgHex }}
                  >
                    {tag.name}
                  </i>
                  {hasTagColor && (
                    <>
                      <input
                        type="color"
                        value={tag.bgHex}
                        title="底色"
                        onChange={(e) =>
                          onChangeConfig((prev) => ({
                            ...prev,
                            tagColors: prev.tagColors.map((t) =>
                              t.id === tag.id
                                ? { ...t, mode: 1, bgHex: e.target.value }
                                : t,
                            ),
                          }))
                        }
                      />
                      <input
                        type="color"
                        value={tag.fgHex}
                        title="文字色"
                        onChange={(e) =>
                          onChangeConfig((prev) => ({
                            ...prev,
                            tagColors: prev.tagColors.map((t) =>
                              t.id === tag.id
                                ? { ...t, mode: 1, fgHex: e.target.value }
                                : t,
                            ),
                          }))
                        }
                      />
                      {tag.mode === 1 && factory && (
                        <button
                          className="btn xs ghost"
                          style={{ padding: '0 4px', height: 20, fontSize: 10 }}
                          title="恢复出厂色"
                          onClick={() =>
                            onChangeConfig((prev) => ({
                              ...prev,
                              tagColors: prev.tagColors.map((t) =>
                                t.id === tag.id
                                  ? {
                                      ...t,
                                      mode: 0,
                                      bgHex: factory.bgHex,
                                      fgHex: factory.fgHex,
                                    }
                                  : t,
                              ),
                            }))
                          }
                        >
                          重置
                        </button>
                      )}
                    </>
                  )}
                </div>
              );
            })}

          {hasPersistTags && (
            <>
              <div
                className="muted"
                style={{
                  fontSize: 10.5,
                  marginTop: 4,
                  paddingTop: 5,
                  borderTop: '1px dashed var(--line-2)',
                  display: 'flex',
                  justifyContent: 'space-between',
                }}
              >
                <span>离线自定义标签</span>
                <span>
                  {fontCharset && !fontCharset.supported ? '仅支持英文与数字' : '支持中英文'}
                </span>
              </div>
              {config.persistTags.map((pt, slotIdx) => {
                const checked = pt.enabled && config.homeTags.includes(pt.tagId);
                const textErr = pt.text
                  ? validateCustomTextByCharset(pt.text, fontCharset, 'label', 40)
                  : null;
                return (
                  <div
                    key={pt.tagId}
                    style={{ display: 'flex', flexDirection: 'column', gap: 2 }}
                  >
                    <div className="cfg-row" style={{ minHeight: 26, gap: 4 }}>
                      <input
                        type="checkbox"
                        checked={checked}
                        title={
                          checked
                            ? '点击关闭此离线自定义标签'
                            : '点击启用此离线自定义标签（上限 5 个底栏标签）'
                        }
                        onChange={(e) => {
                          const nextEnabled = e.target.checked;
                          onChangeConfig((prev) => {
                            if (
                              nextEnabled &&
                              !prev.homeTags.includes(pt.tagId) &&
                              prev.homeTags.length >= 5
                            ) {
                              return prev;
                            }
                            const nextHome = nextEnabled
                              ? prev.homeTags.includes(pt.tagId)
                                ? prev.homeTags
                                : [...prev.homeTags, pt.tagId]
                              : prev.homeTags.filter((id) => id !== pt.tagId);
                            const nextPersist = prev.persistTags.map((item, idx) =>
                              idx === slotIdx ? { ...item, enabled: nextEnabled } : item,
                            ) as AppearanceConfig['persistTags'];
                            return {
                              ...prev,
                              homeTags: nextHome,
                              persistTags: nextPersist,
                            };
                          });
                        }}
                      />
                      <input
                        type="text"
                        placeholder={`自定义标签 #${slotIdx + 1}`}
                        value={pt.text}
                        style={{
                          flex: 1,
                          minWidth: 0,
                          height: 22,
                          fontSize: 11,
                          padding: '0 6px',
                          borderColor: textErr ? 'var(--danger, #e5484d)' : undefined,
                        }}
                        onChange={(e) => {
                          const val = e.target.value;
                          onChangeConfig((prev) => ({
                            ...prev,
                            persistTags: prev.persistTags.map((item, idx) =>
                              idx === slotIdx ? { ...item, text: val } : item,
                            ) as AppearanceConfig['persistTags'],
                          }));
                        }}
                      />
                      <input
                        type="color"
                        value={pt.bgHex}
                        title="底色"
                        onChange={(e) => {
                          const hex = e.target.value;
                          onChangeConfig((prev) => ({
                            ...prev,
                            persistTags: prev.persistTags.map((item, idx) =>
                              idx === slotIdx ? { ...item, bgHex: hex } : item,
                            ) as AppearanceConfig['persistTags'],
                          }));
                        }}
                      />
                      <input
                        type="color"
                        value={pt.fgHex}
                        title="文字色"
                        onChange={(e) => {
                          const hex = e.target.value;
                          onChangeConfig((prev) => ({
                            ...prev,
                            persistTags: prev.persistTags.map((item, idx) =>
                              idx === slotIdx ? { ...item, fgHex: hex } : item,
                            ) as AppearanceConfig['persistTags'],
                          }));
                        }}
                      />
                    </div>
                    {textErr && (
                      <div
                        style={{
                          fontSize: 10,
                          color: 'var(--danger, #e5484d)',
                          paddingLeft: 20,
                        }}
                      >
                        {textErr}
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          )}
        </div>
      </div>

      {/* 3. 表情外观、分钟触发、播放列表与方向（0x37/0x38 + 0x39/0x3A + 0x58/0x59） */}
      <div className="cfg">
        <h5>
          <Smile className="ic" />
          表情与触发
        </h5>

        <div className="face-cfg-grid">
          {/* 左栏：触发参数、外观配色、角标与方向 */}
          <div className="face-cfg-left">
            <div className="cfg-row">
              <span className="lb">分钟表情</span>
              <label className="sw" style={{ marginLeft: 'auto' }}>
                <input
                  type="checkbox"
                  checked={config.minuteFaceEnabled}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({
                      ...prev,
                      minuteFaceEnabled: e.target.checked,
                    }))
                  }
                />
                <span />
              </label>
            </div>

            <div className="cfg-row">
              <label>触发秒</label>
              <input
                type="range"
                min={0}
                max={59}
                value={config.minuteTriggerSecond}
                onChange={(e) =>
                  onChangeConfig((prev) => ({
                    ...prev,
                    minuteTriggerSecond: Number(e.target.value),
                  }))
                }
              />
              <span className="val">{config.minuteTriggerSecond}s</span>
            </div>

            <div className="cfg-row">
              <label>持续</label>
              <input
                type="range"
                min={1}
                max={60}
                value={config.durationSeconds}
                onChange={(e) =>
                  onChangeConfig((prev) => ({
                    ...prev,
                    durationSeconds: Number(e.target.value),
                  }))
                }
              />
              <span className="val">
                {config.durationSeconds === 60 ? '常驻' : `${config.durationSeconds}s`}
              </span>
            </div>

            {hasFaceExt && (
              <>
                <div className="cfg-row">
                  <span className="lb">脸 / 眼 / 标</span>
                  <input
                    type="color"
                    value={config.faceFgHex}
                    title="表情前景色"
                    onChange={(e) =>
                      onChangeConfig((prev) => ({ ...prev, faceFgHex: e.target.value }))
                    }
                  />
                  <input
                    type="color"
                    value={config.faceEyeHex}
                    title="眼睛颜色"
                    onChange={(e) =>
                      onChangeConfig((prev) => ({ ...prev, faceEyeHex: e.target.value }))
                    }
                  />
                  <input
                    type="color"
                    value={config.faceBadgeHex}
                    title="角标颜色"
                    onChange={(e) =>
                      onChangeConfig((prev) => ({ ...prev, faceBadgeHex: e.target.value }))
                    }
                  />
                </div>

                <div className="cfg-row">
                  <span className="lb">角标</span>
                  <select
                    value={config.badgePos}
                    style={{ width: 68, height: 24, padding: '0 4px' }}
                    onChange={(e) =>
                      onChangeConfig((prev) => ({
                        ...prev,
                        badgePos: Number(e.target.value) as 0 | 1 | 2 | 3,
                      }))
                    }
                  >
                    {BADGE_POS_LABELS.map((lb, i) => (
                      <option key={lb} value={i}>
                        {lb}
                      </option>
                    ))}
                  </select>
                  <label className="sw" style={{ marginLeft: 'auto' }}>
                    <input
                      type="checkbox"
                      checked={config.badgeVisible}
                      onChange={(e) =>
                        onChangeConfig((prev) => ({
                          ...prev,
                          badgeVisible: e.target.checked,
                        }))
                      }
                    />
                    <span />
                  </label>
                </div>
              </>
            )}
          </div>

          {/* 右栏：持久化分钟表情播放列表（0x39/0x3A，最多 10 项，支持拖拽排序与角标删除） */}
          <div className="face-cfg-right">
            <div className="pl-head">
              <ListVideo style={{ width: 13, height: 13, color: 'var(--accent)' }} />
              <span>播放列表</span>
              <span className="mono muted" style={{ fontSize: 10.5 }}>
                {plan.length}/{MINUTE_FACE_PLAN_MAX}
              </span>
              {!isDefaultAuto && (
                <button
                  type="button"
                  className="btn xs ghost"
                  style={{
                    marginLeft: 'auto',
                    height: 20,
                    padding: '0 6px',
                    fontSize: 10,
                  }}
                  title="恢复默认自动轮播"
                  onClick={resetPlanToAuto}
                >
                  恢复默认
                </button>
              )}
            </div>

            <div className="pl-grid">
              {plan.map((wireId, idx) => {
                const u = wireId >>> 0;
                const isAuto = u === FACE_WIRE_AUTO;
                const isRandom = u === FACE_WIRE_RANDOM;
                const customSlotIdx = customSlotIndexFromWireId(u);
                const customSlot =
                  customSlotIdx !== null ? mediaSlots[customSlotIdx] : undefined;
                const builtinItem = builtinMap.get(u);
                const showDelete = !isDefaultAuto;
                const isDragTarget =
                  plDragOver === idx && plDragFrom !== null && plDragFrom !== idx;

                return (
                  <div
                    key={`${idx}-${u}`}
                    draggable
                    onDragStart={(e) => {
                      setPlDragFrom(idx);
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (plDragOver !== idx) setPlDragOver(idx);
                    }}
                    onDragLeave={() => {
                      if (plDragOver === idx) setPlDragOver(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (plDragFrom !== null && plDragFrom !== idx) {
                        reorderPlanItem(plDragFrom, idx);
                      }
                      setPlDragFrom(null);
                      setPlDragOver(null);
                    }}
                    onDragEnd={() => {
                      setPlDragFrom(null);
                      setPlDragOver(null);
                    }}
                    className={`pl-item${isDragTarget ? ' drag-over' : ''}`}
                    style={{
                      opacity: plDragFrom === idx ? 0.45 : 1,
                      background:
                        customSlot?.kind === 'sgpk' && customSlot.previewUrls?.[0]
                          ? '#0b0c0f'
                          : undefined,
                    }}
                    title={
                      isAuto
                        ? '自动轮播（默认效果，可拖拽排序）'
                        : isRandom
                          ? '随机内置表情（可拖拽排序）'
                          : customSlotIdx !== null
                            ? `自定义槽 #${String(customSlotIdx + 1).padStart(2, '0')}（可拖拽排序）`
                            : `内置表情：${builtinItem ? formatBuiltinFaceLabel(builtinItem.key) : '未知表情'}（可拖拽排序）`
                    }
                  >
                    <span className="pl-idx">{String(idx + 1).padStart(2, '0')}</span>
                    {showDelete && (
                      <button
                        type="button"
                        className="pl-del"
                        title="移除此项"
                        onClick={(e) => {
                          e.stopPropagation();
                          removePlanItem(idx);
                        }}
                      >
                        <X style={{ width: 9, height: 9 }} />
                      </button>
                    )}

                    {isAuto ? (
                      <>
                        <Sparkles
                          style={{ width: 13, height: 13, color: 'var(--accent)' }}
                        />
                        <span className="pl-lbl">自动</span>
                        <span className="pl-sub">默认</span>
                      </>
                    ) : isRandom ? (
                      <>
                        <Shuffle style={{ width: 13, height: 13, color: '#58b4ff' }} />
                        <span className="pl-lbl">随机</span>
                        <span className="pl-sub">内置池</span>
                      </>
                    ) : customSlotIdx !== null ? (
                      customSlot?.kind === 'sgpk' && customSlot.previewUrls?.[0] ? (
                        <>
                          <img
                            src={customSlot.previewUrls[0]}
                            alt={`槽位 #${customSlotIdx + 1}`}
                            draggable={false}
                            style={{
                              width: '100%',
                              height: '100%',
                              objectFit: 'contain',
                              imageRendering: 'pixelated',
                              borderRadius: 5,
                            }}
                          />
                          <span
                            style={{
                              position: 'absolute',
                              left: 3,
                              bottom: 2,
                              fontSize: 8,
                              fontFamily: 'var(--font-mono)',
                              fontWeight: 700,
                              padding: '0 3px',
                              borderRadius: 3,
                              background: 'rgba(0, 0, 0, 0.72)',
                              color: '#fff',
                            }}
                          >
                            #{String(customSlotIdx + 1).padStart(2, '0')}
                            {customSlot.gif ? ' GIF' : ''}
                          </span>
                        </>
                      ) : (
                        <>
                          <ImageIcon
                            style={{ width: 13, height: 13, color: 'var(--warn)' }}
                          />
                          <span className="pl-lbl">
                            #{String(customSlotIdx + 1).padStart(2, '0')}
                          </span>
                          <span className="pl-sub">空槽</span>
                        </>
                      )
                    ) : (
                      <>
                        <BuiltinFaceCanvas
                          kind={
                            builtinItem?.kind === 'builtin-icon' || ((u >>> 24) & 0xff) === 0x02
                              ? 'builtin-icon'
                              : 'builtin-face'
                          }
                          faceKey={builtinItem?.key ?? 'idle'}
                          width={58}
                          height={42}
                        />
                        <span
                          style={{
                            position: 'absolute',
                            left: 2,
                            right: 2,
                            bottom: 2,
                            fontSize: 9,
                            fontWeight: 600,
                            textAlign: 'center',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            padding: '1px 3px',
                            borderRadius: 3,
                            background: 'rgba(0, 0, 0, 0.72)',
                            color: '#fff',
                          }}
                        >
                          {builtinItem
                            ? formatBuiltinFaceLabel(builtinItem.key)
                            : '未知'}
                        </span>
                      </>
                    )}
                  </div>
                );
              })}

              {plan.length < MINUTE_FACE_PLAN_MAX && (
                <button
                  type="button"
                  className="pl-item add-btn"
                  onClick={() => setPickerOpen(true)}
                  title="点击追加播放项（最多 10 项）"
                >
                  <Plus style={{ width: 16, height: 16 }} />
                  <span style={{ fontSize: 9.5 }}>追加</span>
                </button>
              )}
            </div>

            <div
              className="muted"
              style={{ fontSize: 10.5, lineHeight: 1.45, marginTop: 'auto' }}
            >
              {isDefaultAuto
                ? '默认自动轮播：点击「+」添加自定义图片/GIF 或内置表情，支持拖拽排序。'
                : '按顺序循环播放（静图展示 1 秒，GIF 播放一轮），支持重复添加。'}
            </div>
          </div>
        </div>
      </div>

      {/* 4. 系统设置：硬件 PWM 亮度、夜间降亮、屏幕方向与开机音效（0x55 · 0x38 · 0x59） */}
      <div className="cfg">
        <h5>
          <Settings className="ic" />
          系统设置
        </h5>

        {hasBrightness && (
          <>
            <div className="cfg-row">
              <label>默认亮度</label>
              <input
                type="range"
                min={1}
                max={100}
                value={config.defaultBrightness}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  onChangeConfig((prev) => ({ ...prev, defaultBrightness: v }));
                  onPreviewBrightness(v);
                }}
              />
              <span className="val">{config.defaultBrightness}%</span>
            </div>

            <div className="cfg-row">
              <span className="lb">夜间降低亮度</span>
              <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  onClick={() => setNightParamsOpen((v) => !v)}
                  aria-expanded={nightParamsOpen}
                  title={nightParamsOpen ? '收起夜间亮度参数' : '展开夜间亮度参数'}
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 6,
                    border: '1px solid var(--line-2)',
                    background: nightParamsOpen ? 'var(--panel-3)' : 'transparent',
                    color: 'var(--text-2)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    padding: 0,
                  }}
                >
                  <ChevronDown
                    style={{
                      width: 14,
                      height: 14,
                      transform: nightParamsOpen ? 'rotate(180deg)' : 'none',
                      transition: 'transform 0.18s ease',
                    }}
                  />
                </button>
                <label className="sw">
                  <input
                    type="checkbox"
                    checked={nightEnabled}
                    onChange={(e) =>
                      onChangeConfig((prev) => ({
                        ...prev,
                        nightStartHour: e.target.checked ? 22 : 0,
                        nightEndHour: e.target.checked ? 7 : 0,
                      }))
                    }
                  />
                  <span />
                </label>
              </div>
            </div>

            {nightParamsOpen && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  padding: '8px 10px',
                  borderRadius: 10,
                  background: 'var(--panel-3)',
                  border: '1px solid var(--line)',
                }}
              >
                <div className="cfg-row">
                  <label>夜间亮度</label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={config.nightBrightness}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      onChangeConfig((prev) => ({
                        ...prev,
                        nightBrightness: v,
                      }));
                      onPreviewBrightness(v);
                    }}
                  />
                  <span className="val">{config.nightBrightness}%</span>
                </div>

                <div className="cfg-row" style={{ gap: 6 }}>
                  <span className="lb" style={{ minWidth: 'auto', flexShrink: 0, whiteSpace: 'nowrap' }}>
                    整点时段
                  </span>
                  <div
                    style={{
                      flex: 1,
                      minWidth: 0,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <select
                      value={config.nightStartHour}
                      style={{ height: 26, flex: 1, minWidth: 0, padding: '0 4px', fontSize: 12 }}
                      onChange={(e) =>
                        onChangeConfig((prev) => ({
                          ...prev,
                          nightStartHour: Number(e.target.value),
                        }))
                      }
                    >
                      {Array.from({ length: 24 }, (_, h) => (
                        <option key={h} value={h}>
                          {String(h).padStart(2, '0')}:00
                        </option>
                      ))}
                    </select>
                    <span style={{ flexShrink: 0, fontSize: 11 }}>→</span>
                    <select
                      value={config.nightEndHour}
                      style={{ height: 26, flex: 1, minWidth: 0, padding: '0 4px', fontSize: 12 }}
                      onChange={(e) =>
                        onChangeConfig((prev) => ({
                          ...prev,
                          nightEndHour: Number(e.target.value),
                        }))
                      }
                    >
                      {Array.from({ length: 24 }, (_, h) => (
                        <option key={h} value={h}>
                          {String(h).padStart(2, '0')}:00
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            )}

            <div className="cfg-row">
              <span className="lb">断联降低亮度</span>
              <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  disabled={!config.offlineDimSupported}
                  onClick={() => setOfflineDimParamsOpen((v) => !v)}
                  aria-expanded={offlineDimParamsOpen}
                  title={offlineDimParamsOpen ? '收起断联降亮参数' : '展开断联降亮参数'}
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 6,
                    border: '1px solid var(--line-2)',
                    background: offlineDimParamsOpen ? 'var(--panel-3)' : 'transparent',
                    color: 'var(--text-2)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: config.offlineDimSupported ? 'pointer' : 'not-allowed',
                    opacity: config.offlineDimSupported ? 1 : 0.45,
                    padding: 0,
                  }}
                >
                  <ChevronDown
                    style={{
                      width: 14,
                      height: 14,
                      transform: offlineDimParamsOpen ? 'rotate(180deg)' : 'none',
                      transition: 'transform 0.18s ease',
                    }}
                  />
                </button>
                <label className="sw">
                  <input
                    type="checkbox"
                    checked={config.offlineDimEnabled}
                    disabled={!config.offlineDimSupported}
                    onChange={(e) =>
                      onChangeConfig((prev) => ({
                        ...prev,
                        offlineDimEnabled: e.target.checked,
                        offlineDimDelaySec:
                          prev.offlineDimDelaySec >= 10 && prev.offlineDimDelaySec <= 3600
                            ? prev.offlineDimDelaySec
                            : 30,
                      }))
                    }
                  />
                  <span />
                </label>
              </div>
            </div>

            {!config.offlineDimSupported && (
              <div className="cfg-note">
                当前设备固件暂不支持断联降低亮度，请升级至新版固件后启用。
              </div>
            )}

            {config.offlineDimSupported && offlineDimParamsOpen && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  padding: '8px 10px',
                  borderRadius: 10,
                  background: 'var(--panel-3)',
                  border: '1px solid var(--line)',
                  minWidth: 0,
                }}
              >
                <div className="cfg-row" style={{ gap: 6 }}>
                  <label style={{ minWidth: 'auto', flexShrink: 0, whiteSpace: 'nowrap' }}>
                    断联亮度
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={config.offlineDimBrightness}
                    style={{ minWidth: 0 }}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      onChangeConfig((prev) => ({ ...prev, offlineDimBrightness: v }));
                      onPreviewBrightness(v);
                    }}
                  />
                  <span
                    className="val"
                    style={{ minWidth: 'auto', flexShrink: 0, whiteSpace: 'nowrap' }}
                  >
                    {config.offlineDimBrightness === 0
                      ? '0% 息屏'
                      : `${config.offlineDimBrightness}%`}
                  </span>
                </div>

                <div className="cfg-row" style={{ gap: 6 }}>
                  <label style={{ minWidth: 'auto', flexShrink: 0, whiteSpace: 'nowrap' }}>
                    断联时长
                  </label>
                  <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <input
                      type="number"
                      min={10}
                      max={3600}
                      value={config.offlineDimDelaySec}
                      style={{ width: 64, height: 26, textAlign: 'center', padding: '0 4px' }}
                      onChange={(e) => {
                        const raw = Number(e.target.value);
                        onChangeConfig((prev) => ({
                          ...prev,
                          offlineDimDelaySec: Number.isFinite(raw) ? raw : 10,
                        }));
                      }}
                      onBlur={() =>
                        onChangeConfig((prev) => ({
                          ...prev,
                          offlineDimDelaySec: Math.max(
                            10,
                            Math.min(3600, Math.round(prev.offlineDimDelaySec || 30)),
                          ),
                        }))
                      }
                    />
                    <span className="val" style={{ width: 'auto', minWidth: 'auto', flexShrink: 0 }}>
                      秒
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  {[15, 30, 60, 300].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      className={`pill${config.offlineDimDelaySec === sec ? ' on' : ''}`}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        padding: '3px 0',
                        fontSize: 11,
                        textAlign: 'center',
                      }}
                      onClick={() =>
                        onChangeConfig((prev) => ({ ...prev, offlineDimDelaySec: sec }))
                      }
                    >
                      {sec < 60 ? `${sec}s` : `${sec / 60}m`}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        <div className="cfg-row">
          <span className="lb">屏幕旋转180°</span>
          <label className="sw" style={{ marginLeft: 'auto' }}>
            <input
              type="checkbox"
              checked={config.savedOrientation === 1}
              onChange={(e) =>
                onChangeConfig((prev) => ({
                  ...prev,
                  savedOrientation: e.target.checked ? 1 : 0,
                }))
              }
            />
            <span />
          </label>
        </div>

        {hasFaceExt && (
          <div className="cfg-row">
            <span className="lb">开机音效</span>
            <label className="sw" style={{ marginLeft: 'auto' }}>
              <input
                type="checkbox"
                checked={config.startupBeep}
                onChange={(e) =>
                  onChangeConfig((prev) => ({
                    ...prev,
                    startupBeep: e.target.checked,
                  }))
                }
              />
              <span />
            </label>
          </div>
        )}

        <button
          type="button"
          className={`btn xs ${confirmReset ? 'danger' : 'ghost'}`}
          style={{ marginTop: 'auto', alignSelf: 'flex-end' }}
          onClick={() => {
            if (!confirmReset) {
              setConfirmReset(true);
              window.setTimeout(() => setConfirmReset(false), 3000);
              return;
            }
            setConfirmReset(false);
            onFactoryReset();
          }}
        >
          <RotateCcw style={{ width: 11, height: 11 }} />
          {confirmReset ? '再次点击确认重置' : '恢复设备默认'}
        </button>
      </div>

      {/* 播放列表内容选择弹窗（Portal 挂载到 document.body，在网页最顶层完整展示，支持右上角 ▶ 10秒实机预览） */}
      {pickerOpen &&
        createPortal(
          <div
            className="modal-wrap"
            style={{ zIndex: 90 }}
            onClick={() => setPickerOpen(false)}
            role="dialog"
            aria-modal="true"
          >
            <div
              className="modal md"
              style={{ width: 'min(700px, 100%)' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="m-head">
                <ListVideo style={{ width: 18, height: 18, color: 'var(--accent)' }} />
                <div style={{ flex: 1 }}>
                  <span className="eyebrow">分钟表情播放列表</span>
                  <h3>选择要添加的播放内容</h3>
                </div>
                <span className="chip mono">
                  已选 {plan.length} / {MINUTE_FACE_PLAN_MAX}
                </span>
                <button
                  type="button"
                  className="btn icon xs"
                  onClick={() => setPickerOpen(false)}
                >
                  <X style={{ width: 14, height: 14 }} />
                </button>
              </div>

              <div
                className="m-body"
                style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
              >
                {/* 分类筛选切换 */}
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                  {(
                    [
                      ['all', '全部'],
                      ['face', `动态表情 (${builtinFaceItems.length})`],
                      ['icon', `动态图标 (${builtinIconItems.length})`],
                      ['media', `图片/GIF (${sgpkMediaEntries.length})`],
                    ] as const
                  ).map(([tabId, label]) => (
                    <button
                      key={tabId}
                      type="button"
                      className={`btn xs ${pickerTab === tabId ? 'pri' : 'ghost'}`}
                      onClick={() => setPickerTab(tabId)}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {/* 1. 特殊模式：AUTO 与 随机 */}
                {pickerTab === 'all' && (
                <div className="pl-picker-sec">
                  <div className="pl-picker-title">
                    <Sparkles style={{ width: 13, height: 13, color: 'var(--accent)' }} />
                    默认与随机模式
                  </div>
                  <div
                    className="pl-picker-grid"
                    style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      className="pl-pick-card"
                      onClick={() => appendPlanItem(FACE_WIRE_AUTO)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          appendPlanItem(FACE_WIRE_AUTO);
                        }
                      }}
                    >
                      <button
                        type="button"
                        className="pl-pick-play"
                        title={isConnected ? '在设备上预览默认效果（10 秒）' : '请先连接设备'}
                        onClick={(e) => {
                          e.stopPropagation();
                          onPlayFaceWireId(FACE_WIRE_AUTO, '默认自动轮播');
                        }}
                      >
                        <Play style={{ width: 9, height: 9, fill: 'currentColor' }} />
                      </button>
                      <Sparkles style={{ width: 16, height: 16, color: 'var(--accent)' }} />
                      <b style={{ fontSize: 12.5 }}>自动</b>
                      <span className="muted" style={{ fontSize: 10.5 }}>
                        默认自动轮播（待机 / 惊讶 / 随机）
                      </span>
                    </div>

                    <div
                      role="button"
                      tabIndex={0}
                      className="pl-pick-card"
                      onClick={() => appendPlanItem(FACE_WIRE_RANDOM)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          appendPlanItem(FACE_WIRE_RANDOM);
                        }
                      }}
                    >
                      <button
                        type="button"
                        className="pl-pick-play"
                        title={isConnected ? '在设备上预览随机表情（10 秒）' : '请先连接设备'}
                        onClick={(e) => {
                          e.stopPropagation();
                          onPlayFaceWireId(FACE_WIRE_RANDOM, '随机内置');
                        }}
                      >
                        <Play style={{ width: 9, height: 9, fill: 'currentColor' }} />
                      </button>
                      <Shuffle style={{ width: 16, height: 16, color: '#58b4ff' }} />
                      <b style={{ fontSize: 12.5 }}>随机内置</b>
                      <span className="muted" style={{ fontSize: 10.5 }}>
                        从内置表情池随机挑选 1 个
                      </span>
                    </div>
                  </div>
                </div>
                )}

                {/* 2. 内置动态表情（0x01xxxxxx） */}
                {(pickerTab === 'all' || pickerTab === 'face') && (
                <div className="pl-picker-sec">
                  <div className="pl-picker-title">
                    <Smile style={{ width: 13, height: 13, color: '#ffb020' }} />
                    内置动态表情
                    <span className="mono muted">×{builtinFaceItems.length}</span>
                    <span className="muted" style={{ fontSize: 10.5, fontWeight: 500, marginLeft: 'auto' }}>
                      点击卡片添加 · 点击右上角 ▶ 设备预览 10 秒
                    </span>
                  </div>
                  <div className="pl-picker-grid">
                    {builtinFaceItems.map((face) => {
                      const zhLabel = formatBuiltinFaceLabel(face.key);
                      return (
                        <div
                          key={face.wireId}
                          role="button"
                          tabIndex={0}
                          className="pl-pick-card"
                          style={{ padding: 6, gap: 5 }}
                          onClick={() => appendPlanItem(face.wireId)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              appendPlanItem(face.wireId);
                            }
                          }}
                          title={`点击添加到播放列表 · ${zhLabel}`}
                        >
                          <button
                            type="button"
                            className="pl-pick-play"
                            title={
                              isConnected
                                ? `在设备上预览「${zhLabel}」（10 秒）`
                                : '请先连接设备'
                            }
                            onClick={(e) => {
                              e.stopPropagation();
                              onPlayFaceWireId(face.wireId, zhLabel);
                            }}
                          >
                            <Play style={{ width: 9, height: 9, fill: 'currentColor' }} />
                          </button>
                          <BuiltinFaceCanvas
                            kind="builtin-face"
                            faceKey={face.key}
                            width={84}
                            height={56}
                          />
                          <b style={{ fontSize: 11.5 }}>{zhLabel}</b>
                        </div>
                      );
                    })}
                  </div>
                </div>
                )}

                {/* 2b. 内置动态图标（0x02xxxxxx，PROC 固件专属） */}
                {(pickerTab === 'all' || pickerTab === 'icon') && builtinIconItems.length > 0 && (
                  <div className="pl-picker-sec">
                    <div className="pl-picker-title">
                      <Shapes style={{ width: 13, height: 13, color: '#22b8cf' }} />
                      内置动态图标
                      <span className="mono muted">×{builtinIconItems.length}</span>
                    </div>
                    <div className="pl-picker-grid">
                      {builtinIconItems.map((icon) => {
                        const zhLabel = formatBuiltinFaceLabel(icon.key);
                        return (
                          <div
                            key={icon.wireId}
                            role="button"
                            tabIndex={0}
                            className="pl-pick-card"
                            style={{ padding: 6, gap: 5 }}
                            onClick={() => appendPlanItem(icon.wireId)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                appendPlanItem(icon.wireId);
                              }
                            }}
                            title={`点击添加到播放列表 · ${zhLabel}`}
                          >
                            <button
                              type="button"
                              className="pl-pick-play"
                              title={
                                isConnected
                                  ? `在设备上预览图标「${zhLabel}」（10 秒）`
                                  : '请先连接设备'
                              }
                              onClick={(e) => {
                                e.stopPropagation();
                                onPlayFaceWireId(icon.wireId, zhLabel);
                              }}
                            >
                              <Play style={{ width: 9, height: 9, fill: 'currentColor' }} />
                            </button>
                            <BuiltinFaceCanvas
                              kind="builtin-icon"
                              faceKey={icon.key}
                              width={84}
                              height={56}
                            />
                            <b style={{ fontSize: 11.5 }}>{zhLabel}</b>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 3. 回读与上传的图片 / GIF 槽位 */}
                {(pickerTab === 'all' || pickerTab === 'media') && (
                <div className="pl-picker-sec">
                  <div className="pl-picker-title">
                    <ImageIcon style={{ width: 13, height: 13, color: 'var(--accent)' }} />
                    图片 / GIF 槽位
                    <span className="mono muted">×{sgpkMediaEntries.length}</span>
                  </div>
                  {sgpkMediaEntries.length > 0 ? (
                    <div className="pl-picker-grid">
                      {sgpkMediaEntries.map(({ slot, idx }) => {
                        const wireId = customWireIdFromSlotIndex(idx);
                        const slotLabel = `槽位 #${String(idx + 1).padStart(2, '0')}`;
                        return (
                          <div
                            key={idx}
                            role="button"
                            tabIndex={0}
                            className="pl-pick-card media"
                            onClick={() => appendPlanItem(wireId)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                appendPlanItem(wireId);
                              }
                            }}
                            title={`点击追加 · ${slotLabel}${slot.name ? ` (${slot.name})` : ''}`}
                          >
                            <button
                              type="button"
                              className="pl-pick-play"
                              title={
                                isConnected
                                  ? `在设备上播放${slotLabel}（10 秒）`
                                  : '请先连接设备'
                              }
                              onClick={(e) => {
                                e.stopPropagation();
                                onPlayFaceWireId(wireId, slotLabel);
                              }}
                            >
                              <Play style={{ width: 9, height: 9, fill: 'currentColor' }} />
                            </button>
                            {slot.previewUrls?.[0] ? (
                              <img
                                src={slot.previewUrls[0]}
                                alt={slot.name ?? slotLabel}
                                style={{
                                  width: '100%',
                                  height: 52,
                                  objectFit: 'contain',
                                  imageRendering: 'pixelated',
                                  borderRadius: 6,
                                }}
                              />
                            ) : (
                              <ImageIcon style={{ width: 18, height: 18, color: '#888' }} />
                            )}
                            <span
                              className="mono"
                              style={{ fontSize: 10, color: '#e7e7e8', fontWeight: 700 }}
                            >
                              #{String(idx + 1).padStart(2, '0')}
                              {slot.gif
                                ? ` · GIF (${slot.frames?.length ?? 1}帧)`
                                : ' · 静图'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div
                      className="muted"
                      style={{
                        fontSize: 11.5,
                        padding: '12px 14px',
                        borderRadius: 10,
                        border: '1px dashed var(--line-2)',
                      }}
                    >
                      暂无可用的图片或 GIF 素材。请先在控制台的「图片 / GIF 槽位」中添加，或连接设备同步已有素材。
                    </div>
                  )}
                </div>
                )}
              </div>

              <div className="m-foot">
                <span className="muted" style={{ fontSize: 11.5, marginRight: 'auto' }}>
                  可连续点击多项快速追加（满 {MINUTE_FACE_PLAN_MAX} 项自动关闭），支持重复选择
                </span>
                <button
                  type="button"
                  className="btn sm primary"
                  onClick={() => setPickerOpen(false)}
                >
                  完成
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
