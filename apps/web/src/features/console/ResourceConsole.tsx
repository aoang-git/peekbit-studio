import { useRef, useState } from 'react';
import {
  ChevronUp,
  Film,
  Image as ImageIcon,
  Moon,
  Palette,
  Play,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Smile,
  Sun,
  Tag,
} from 'lucide-react';
import { BoardRegistry, type BoardManifest } from '@peekbit/protocol';
import { DeviceCase } from '@/components/DeviceCase';
import { PixelSprite } from '@/components/PixelSprite';
import { ScreenPreview } from '@/components/ScreenPreview';
import {
  fontColorToCss,
  isDarkHex,
  type AnimKind,
  type AppearanceConfig,
  type AvatarKind,
  type ClockLayout,
  type FontSlotItem,
  type MediaSlotItem,
} from '@/types/workbench';

interface ResourceConsoleProps {
  board: BoardManifest;
  timeText: string;
  config: AppearanceConfig;
  fontSlots: FontSlotItem[];
  activeFontSlot: number;
  mediaSlots: MediaSlotItem[];
  isConnected: boolean;
  syncing: boolean;
  onChangeConfig: (updater: (prev: AppearanceConfig) => AppearanceConfig) => void;
  onSelectFontSlot: (index: number) => void;
  onOpenSlotEditor: (index: number) => void;
  onPreviewBrightness: (percent: number) => void;
  onSyncToDevice: () => void;
}

const ANIM_OPTIONS: Array<{ id: AnimKind; label: string; glyph: string }> = [
  { id: 'flip', label: '翻页', glyph: '8' },
  { id: 'slide', label: '滑动', glyph: '8' },
  { id: 'fade', label: '淡入', glyph: '8' },
  { id: 'dissolve', label: '像素溶解', glyph: '8' },
  { id: 'none', label: '无动画', glyph: '8' },
];

export function ResourceConsole({
  board,
  timeText,
  config,
  fontSlots,
  activeFontSlot,
  mediaSlots,
  isConnected,
  syncing,
  onChangeConfig,
  onSelectFontSlot,
  onOpenSlotEditor,
  onPreviewBrightness,
  onSyncToDevice,
}: ResourceConsoleProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [animTrigger, setAnimTrigger] = useState(0);
  const slotsRef = useRef<HTMLDivElement | null>(null);
  const uiMeta = BoardRegistry.getUiMeta(board);

  const hmText = `${timeText.slice(0, 2)}:${timeText.slice(2, 4)}`;
  const usagePct = Math.min(100, Math.round((mediaSlots.length / 32) * 100));

  const showGrad = (f: AppearanceConfig['fa']) =>
    f.mode === 'solid' && isDarkHex(f.c1)
      ? 'linear-gradient(#fff,#fff)'
      : fontColorToCss(f);

  const autoAdjustDigitColor = (next: AppearanceConfig): AppearanceConfig => {
    const needLight =
      !next.tile ||
      next.lay === 'big' ||
      next.lay === 'agent' ||
      isDarkHex(next.tb);
    if (next.fa.mode !== 'solid') return next;
    if (needLight && isDarkHex(next.fa.c1)) {
      return { ...next, fa: { ...next.fa, c1: '#ffffff' } };
    }
    if (!needLight && !isDarkHex(next.fa.c1) && next.fa.c1.toLowerCase() === '#ffffff') {
      return { ...next, fa: { ...next.fa, c1: '#111111' } };
    }
    return next;
  };

  return (
    <section className={`console${drawerOpen ? ' open' : ''}`}>
      <div className="con-bar">
        <div className="con-rail">
          <span className="eyebrow">03</span>
          <b>资源管理</b>
        </div>

        <div className="con-dev">
          <div className="con-prev">
            <DeviceCase board={board} caseColor={uiMeta.defaultCaseColor}>
              <ScreenPreview
                board={board}
                timeText={timeText}
                config={config}
                applyBrightness
                animTriggerKey={animTrigger}
              />
            </DeviceCase>
          </div>
        </div>

        <div className="con-fonts">
          <div className="pair">
            {fontSlots.map((slot, idx) => {
              const active = idx === activeFontSlot;
              return (
                <button
                  key={idx}
                  className={`font-slot${active ? ' active' : ''}${slot.ff ? '' : ' empty'}`}
                  onClick={() => onSelectFontSlot(idx)}
                  title={slot.builtin ? `内置字体：${slot.name}` : '自定义 SFNT v2 字体槽'}
                >
                  <span className="smpw">
                    {slot.ff ? (
                      <span className="smp" style={{ fontFamily: slot.ff }}>
                        {hmText}
                      </span>
                    ) : (
                      <Plus style={{ width: 13, height: 13, opacity: 0.45 }} />
                    )}
                  </span>
                  <span className="nm">{slot.name || `自定义槽 ${idx - 1}`}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="con-slots">
          <div className="con-sub">
            <ImageIcon style={{ width: 14, height: 14 }} />
            图片 / GIF 槽位
            <em>{mediaSlots.length} / 32</em>
            <span className="right">
              <em>SGPK v3 · {usagePct}%</em>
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
            {mediaSlots.map((slot, i) => (
              <button
                key={i}
                className={`slot${slot.kind === 'grad' ? ' grad' : ''}`}
                onClick={() => onOpenSlotEditor(i)}
                title={`槽位 #${String(i + 1).padStart(2, '0')}${slot.gif ? ' · GIF' : ' · 图片'}`}
              >
                <span className="no">{String(i + 1).padStart(2, '0')}</span>
                {slot.kind === 'face' ? (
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
              </button>
            ))}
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

        <div className="con-act">
          <button
            className="btn sm primary"
            onClick={() => setDrawerOpen((v) => !v)}
          >
            <SlidersHorizontal style={{ width: 14, height: 14 }} />
            更多配置
            <ChevronUp
              style={{
                width: 14,
                height: 14,
                marginLeft: 'auto',
                transform: drawerOpen ? 'rotate(180deg)' : 'none',
                transition: 'transform 0.25s var(--ease)',
              }}
            />
          </button>
          <button
            className="btn sm"
            onClick={onSyncToDevice}
            disabled={syncing}
            title={isConnected ? '将当前配置写入设备 Flash 并同步时间' : '未连接串口，点击将提示连接'}
          >
            <RefreshCw
              style={{
                width: 14,
                height: 14,
                animation: syncing ? 'spin 1s linear infinite' : undefined,
              }}
            />
            {syncing ? '同步中…' : '同步设备'}
          </button>
        </div>
      </div>

      {/* 展开的 5 列配置抽屉 */}
      <div className="con-more">
        <div className="con-more-wrap">
          <div className="con-more-in">
            {/* 1. 字体颜色 / 渐变 */}
            <div className="cfg">
              <h5>
                <Palette className="ic" />
                字体颜色 / 渐变
                <span className="muted">FONT A · B</span>
              </h5>
              {(['fa', 'fb'] as const).map((fk) => {
                const f = config[fk];
                const isA = fk === 'fa';
                return (
                  <div key={fk} className="font-cfg">
                    <div className="nm">
                      {isA ? '字体 A · 时分' : '字体 B · 秒 / 副显示'}
                      <span className="smpw">
                        <span
                          className="smp"
                          style={{
                            backgroundImage: showGrad(f),
                            fontFamily: isA ? config.fontA : config.fontB,
                          }}
                        >
                          {isA ? '01:48' : '29'}
                        </span>
                      </span>
                    </div>
                    <div className="cfg-row">
                      <div className="seg">
                        <button
                          className={f.mode === 'solid' ? 'active' : ''}
                          onClick={() =>
                            onChangeConfig((prev) => ({
                              ...prev,
                              [fk]: { ...prev[fk], mode: 'solid' },
                            }))
                          }
                        >
                          纯色
                        </button>
                        <button
                          className={f.mode === 'grad' ? 'active' : ''}
                          onClick={() =>
                            onChangeConfig((prev) => ({
                              ...prev,
                              [fk]: { ...prev[fk], mode: 'grad' },
                            }))
                          }
                        >
                          渐变
                        </button>
                      </div>
                      <input
                        type="color"
                        value={f.c1}
                        onChange={(e) =>
                          onChangeConfig((prev) => ({
                            ...prev,
                            [fk]: { ...prev[fk], c1: e.target.value },
                          }))
                        }
                      />
                      <input
                        type="color"
                        value={f.c2}
                        style={{ opacity: f.mode === 'solid' ? 0.35 : 1 }}
                        onChange={(e) =>
                          onChangeConfig((prev) => ({
                            ...prev,
                            [fk]: { ...prev[fk], c2: e.target.value, mode: 'grad' },
                          }))
                        }
                      />
                      <div
                        className="grad-strip"
                        style={{ background: fontColorToCss(f) }}
                      />
                    </div>
                    <div className="cfg-row">
                      <label>渐变角度</label>
                      <input
                        type="range"
                        min={0}
                        max={360}
                        value={f.ang}
                        onChange={(e) =>
                          onChangeConfig((prev) => ({
                            ...prev,
                            [fk]: { ...prev[fk], ang: Number(e.target.value) },
                          }))
                        }
                      />
                      <span className="val">{f.ang}°</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 2. 标签颜色 */}
            <div className="cfg">
              <h5>
                <Tag className="ic" />
                标签颜色
                <span className="muted">底色 · 文字</span>
              </h5>
              <div style={{ display: 'grid', gap: 6 }}>
                {(['date', 'week', 'lunar', 'abc'] as const).map((pk) => {
                  const p = config.pills[pk];
                  return (
                    <div key={pk} className="cfg-row">
                      <span className="lb" style={{ minWidth: 40 }}>
                        {p.name}
                      </span>
                      <i
                        className="pill-demo"
                        style={{ background: p.c, color: p.tc }}
                      >
                        {p.text}
                      </i>
                      <input
                        type="color"
                        value={p.c}
                        title="底色"
                        onChange={(e) =>
                          onChangeConfig((prev) => ({
                            ...prev,
                            pills: {
                              ...prev.pills,
                              [pk]: { ...prev.pills[pk], c: e.target.value },
                            },
                          }))
                        }
                      />
                      <input
                        type="color"
                        value={p.tc}
                        title="文字颜色"
                        onChange={(e) =>
                          onChangeConfig((prev) => ({
                            ...prev,
                            pills: {
                              ...prev.pills,
                              [pk]: { ...prev.pills[pk], tc: e.target.value },
                            },
                          }))
                        }
                      />
                      <label className="sw">
                        <input
                          type="checkbox"
                          checked={p.on}
                          onChange={(e) =>
                            onChangeConfig((prev) => ({
                              ...prev,
                              pills: {
                                ...prev.pills,
                                [pk]: { ...prev.pills[pk], on: e.target.checked },
                              },
                            }))
                          }
                        />
                        <span />
                      </label>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 3. 表情 & 显示 */}
            <div className="cfg">
              <h5>
                <Smile className="ic" />
                表情 & 显示
              </h5>
              <div className="cfg-row">
                <span className="lb">布局</span>
                <select
                  value={config.lay}
                  style={{ flex: 1, height: 28 }}
                  onChange={(e) =>
                    onChangeConfig((prev) =>
                      autoAdjustDigitColor({
                        ...prev,
                        lay: e.target.value as ClockLayout,
                      }),
                    )
                  }
                >
                  <option value="tiles">头像 + 翻页块</option>
                  <option value="tiles6">六位翻页（含秒）</option>
                  <option value="big">大字 HH:MM:SS</option>
                  <option value="agent">Agent 工作状态</option>
                </select>
              </div>
              <div className="cfg-row">
                <span className="lb">表情</span>
                <div className="seg">
                  {(
                    [
                      ['face', '圆脸'],
                      ['ghost', '幽灵'],
                      ['cat', '猫'],
                      ['slot', '槽位'],
                    ] as Array<[AvatarKind, string]>
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      className={config.av === val ? 'active' : ''}
                      onClick={() =>
                        onChangeConfig((prev) => ({ ...prev, av: val }))
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="cfg-row">
                <span className="lb">表情颜色</span>
                <input
                  type="color"
                  value={config.face}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({ ...prev, face: e.target.value }))
                  }
                />
                <span className="muted" style={{ fontSize: 11 }}>
                  眼睛
                </span>
                <input
                  type="color"
                  value={config.eye}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({ ...prev, eye: e.target.value }))
                  }
                />
              </div>
              <div className="cfg-row">
                <span className="lb">数字底块</span>
                <input
                  type="color"
                  value={config.tb}
                  onChange={(e) =>
                    onChangeConfig((prev) =>
                      autoAdjustDigitColor({ ...prev, tb: e.target.value }),
                    )
                  }
                />
                <label className="sw" style={{ marginLeft: 'auto' }}>
                  <input
                    type="checkbox"
                    checked={config.tile}
                    onChange={(e) =>
                      onChangeConfig((prev) =>
                        autoAdjustDigitColor({ ...prev, tile: e.target.checked }),
                      )
                    }
                  />
                  <span />
                </label>
              </div>
              <div className="cfg-row">
                <span className="lb">反显</span>
                <label className="sw" style={{ marginLeft: 'auto' }}>
                  <input
                    type="checkbox"
                    checked={config.inv}
                    onChange={(e) =>
                      onChangeConfig((prev) => ({ ...prev, inv: e.target.checked }))
                    }
                  />
                  <span />
                </label>
              </div>
              <div className="cfg-row">
                <span className="lb">冒号闪烁</span>
                <label className="sw" style={{ marginLeft: 'auto' }}>
                  <input
                    type="checkbox"
                    checked={config.blink}
                    onChange={(e) =>
                      onChangeConfig((prev) => ({ ...prev, blink: e.target.checked }))
                    }
                  />
                  <span />
                </label>
              </div>
            </div>

            {/* 4. 动画 */}
            <div className="cfg">
              <h5>
                <Film className="ic" />
                数字切换动画
              </h5>
              <div className="anim-grid">
                {ANIM_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    className={config.anim === opt.id ? 'active' : ''}
                    onClick={() => {
                      onChangeConfig((prev) => ({ ...prev, anim: opt.id }));
                      setAnimTrigger((k) => k + 1);
                    }}
                  >
                    <span className="ai">{opt.glyph}</span>
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="cfg-row">
                <label>时长</label>
                <input
                  type="range"
                  min={150}
                  max={1200}
                  value={config.dur}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({
                      ...prev,
                      dur: Number(e.target.value),
                    }))
                  }
                />
                <span className="val">{config.dur}ms</span>
              </div>
              <button
                className="btn sm"
                onClick={() => setAnimTrigger((k) => k + 1)}
              >
                <Play style={{ width: 13, height: 13 }} />
                预览一次切换
              </button>
            </div>

            {/* 5. 亮度 / 夜间模式 */}
            <div className="cfg">
              <h5>
                <Sun className="ic" />
                亮度 / 夜间模式
              </h5>
              <div className="cfg-row">
                <label>亮度</label>
                <input
                  type="range"
                  min={5}
                  max={100}
                  value={config.bri}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    onChangeConfig((prev) => ({ ...prev, bri: val }));
                    onPreviewBrightness(val);
                  }}
                />
                <span className="val">{config.bri}%</span>
              </div>
              <div className="cfg-row">
                <label>夜间亮度</label>
                <input
                  type="range"
                  min={1}
                  max={60}
                  value={config.nbri}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({
                      ...prev,
                      nbri: Number(e.target.value),
                    }))
                  }
                />
                <span className="val">{config.nbri}%</span>
              </div>
              <div className="night-box">
                <Moon style={{ width: 14, height: 14 }} />
                <input
                  type="time"
                  value={config.nightStart}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({
                      ...prev,
                      nightStart: e.target.value,
                    }))
                  }
                />
                →
                <input
                  type="time"
                  value={config.nightEnd}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({
                      ...prev,
                      nightEnd: e.target.value,
                    }))
                  }
                />
              </div>
              <div className="cfg-row">
                <span className="lb">夜间分时</span>
                <label className="sw" style={{ marginLeft: 'auto' }}>
                  <input
                    type="checkbox"
                    checked={config.nightAuto}
                    onChange={(e) =>
                      onChangeConfig((prev) => ({
                        ...prev,
                        nightAuto: e.target.checked,
                      }))
                    }
                  />
                  <span />
                </label>
              </div>
              <div className="cfg-row">
                <span className="lb">夜间预览</span>
                <label className="sw" style={{ marginLeft: 'auto' }}>
                  <input
                    type="checkbox"
                    checked={config.night}
                    onChange={(e) =>
                      onChangeConfig((prev) => ({
                        ...prev,
                        night: e.target.checked,
                      }))
                    }
                  />
                  <span />
                </label>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
