import { useState } from 'react';
import {
  Bot,
  Palette,
  RefreshCw,
  RotateCcw,
  Smile,
  Sun,
  Tag,
} from 'lucide-react';
import {
  BUILTIN_TAGS_FACTORY,
  UFW1_FEATURES,
  type ClockColorMode,
} from '@peekbit/protocol';
import {
  BADGE_POS_LABELS,
  CLOCK_ANIMATION_LABELS,
  CLOCK_ELEMENT_LABELS,
  type AppearanceConfig,
} from '@/types/workbench';

export interface FirmwareConfigPanelProps {
  features: number;
  config: AppearanceConfig;
  onChangeConfig: (updater: (prev: AppearanceConfig) => AppearanceConfig) => void;
  onPreviewBrightness: (percent: number) => void;
  onPreviewAgentOnDevice: () => void;
  onClearAgentOnDevice: () => void;
  onFactoryReset: () => void;
}

/**
 * 绑定固件 AgentTick_NV3007_279_428x142_USB 的真实可修改配置面板。
 * 所有分组按 GET_CAPS.features 能力位门控，确保后续固件更新自然兼容。
 */
export function AgentTickConfigPanel({
  features,
  config,
  onChangeConfig,
  onPreviewBrightness,
  onPreviewAgentOnDevice,
  onClearAgentOnDevice,
  onFactoryReset,
}: FirmwareConfigPanelProps) {
  const [selectedElement, setSelectedElement] = useState<number>(-1); // -1 = 全部元素统一设置
  const [confirmReset, setConfirmReset] = useState(false);

  const hasCard = (features & UFW1_FEATURES.CLOCK_CARD) !== 0;
  const hasTagColor = (features & UFW1_FEATURES.TAG_COLOR_PROFILE) !== 0;
  const hasBrightness = (features & UFW1_FEATURES.PWM_BRIGHTNESS) !== 0;
  const hasFaceExt = (features & UFW1_FEATURES.FACE_EXT_DOMAIN1) !== 0;
  const hasAgentV2 = (features & UFW1_FEATURES.AGENT_GROUP_V2) !== 0;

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
          <span className="muted">0x3C · 0x51</span>
        </h5>

        <div className="cfg-row">
          <span className="lb">默认色</span>
          <input
            type="color"
            value={config.defaultColorHex}
            onChange={(e) =>
              onChangeConfig((prev) => ({ ...prev, defaultColorHex: e.target.value }))
            }
          />
          <span className="mono muted" style={{ fontSize: 11 }}>
            {config.defaultColorHex.toUpperCase()}
          </span>
        </div>

        <div className="cfg-row">
          <span className="lb">作用范围</span>
          <select
            value={selectedElement}
            style={{ flex: 1, height: 26 }}
            onChange={(e) => setSelectedElement(Number(e.target.value))}
          >
            <option value={-1}>全部 8 元素统一</option>
            {CLOCK_ELEMENT_LABELS.map((lb, idx) => (
              <option key={lb} value={idx}>
                {lb}
              </option>
            ))}
          </select>
        </div>

        <div className="cfg-row">
          <div className="seg full">
            {(
              [
                [0, '继承默认'],
                [1, '纯色'],
                [2, '上下渐变'],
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
        </div>

        {activeEl.mode !== 0 && (
          <div className="cfg-row">
            <span className="lb">{activeEl.mode === 1 ? '颜色' : '上 / 下'}</span>
            <input
              type="color"
              value={activeEl.topHex}
              onChange={(e) => updateClockElements({ topHex: e.target.value })}
            />
            {activeEl.mode === 2 && (
              <input
                type="color"
                value={activeEl.bottomHex}
                onChange={(e) => updateClockElements({ bottomHex: e.target.value })}
              />
            )}
            <div
              className="grad-strip"
              style={{
                background:
                  activeEl.mode === 1
                    ? activeEl.topHex
                    : `linear-gradient(90deg, ${activeEl.topHex}, ${activeEl.bottomHex})`,
              }}
            />
          </div>
        )}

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
      </div>

      {/* 2. 底部 8 个内置标签与配色（0x32 + 0x52/0x53） */}
      <div className="cfg">
        <h5>
          <Tag className="ic" />
          底部标签
          <span className="muted">{config.homeTags.length}/5 启用</span>
        </h5>
        <div
          style={{
            display: 'grid',
            gap: 5,
            maxHeight: 185,
            overflow: 'auto',
            paddingRight: 2,
          }}
        >
          {config.tagColors.map((tag, idx) => {
            const enabled = config.homeTags.includes(tag.id);
            const factory = BUILTIN_TAGS_FACTORY[idx];
            return (
              <div key={tag.id} className="cfg-row" style={{ minHeight: 24 }}>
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
                          tagColors: prev.tagColors.map((t, i) =>
                            i === idx ? { ...t, mode: 1, bgHex: e.target.value } : t,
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
                          tagColors: prev.tagColors.map((t, i) =>
                            i === idx ? { ...t, mode: 1, fgHex: e.target.value } : t,
                          ),
                        }))
                      }
                    />
                    {tag.mode === 1 && (
                      <button
                        className="btn xs ghost"
                        style={{ padding: '0 4px', height: 20, fontSize: 10 }}
                        title="恢复出厂色"
                        onClick={() =>
                          onChangeConfig((prev) => ({
                            ...prev,
                            tagColors: prev.tagColors.map((t, i) =>
                              i === idx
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
        </div>
      </div>

      {/* 3. 表情外观、分钟触发与方向（0x37/0x38 + 0x58/0x59） */}
      <div className="cfg">
        <h5>
          <Smile className="ic" />
          表情与触发
          <span className="muted">0x38 · 0x59</span>
        </h5>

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

        <div className="cfg-row">
          <span className="lb">旋转180°</span>
          <label className="sw">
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
          {hasFaceExt && (
            <>
              <span className="muted" style={{ marginLeft: 'auto', fontSize: 11 }}>
                开机音
              </span>
              <label className="sw">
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
            </>
          )}
        </div>
      </div>

      {/* 4. 硬件 PWM 亮度与夜间降亮（0x54/0x55/0x56） */}
      {hasBrightness && (
        <div className="cfg">
          <h5>
            <Sun className="ic" />
            亮度与夜间
            <span className="muted">0x55 · 0x56</span>
          </h5>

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
            <label>夜间亮度</label>
            <input
              type="range"
              min={0}
              max={100}
              value={config.nightBrightness}
              onChange={(e) =>
                onChangeConfig((prev) => ({
                  ...prev,
                  nightBrightness: Number(e.target.value),
                }))
              }
            />
            <span className="val">{config.nightBrightness}%</span>
          </div>

          <div className="cfg-row">
            <span className="lb">夜间降亮</span>
            <label className="sw" style={{ marginLeft: 'auto' }}>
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

          {nightEnabled && (
            <div className="cfg-row">
              <span className="lb">整点时段</span>
              <select
                value={config.nightStartHour}
                style={{ height: 26, width: 64 }}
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
              <span>→</span>
              <select
                value={config.nightEndHour}
                style={{ height: 26, width: 64 }}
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
          )}

          <div className="cfg-row">
            <span className="lb">夜间预览</span>
            <label className="sw" style={{ marginLeft: 'auto' }}>
              <input
                type="checkbox"
                checked={config.nightPreview}
                onChange={(e) =>
                  onChangeConfig((prev) => ({
                    ...prev,
                    nightPreview: e.target.checked,
                  }))
                }
              />
              <span />
            </label>
          </div>

          <button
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
      )}

      {/* 5. Agent 状态页视觉（0x60 TLV 联机生效，不写 Flash） */}
      {hasAgentV2 && (
        <div className="cfg">
          <h5>
            <Bot className="ic" />
            Agent 视觉
            <span className="muted">0x60 TLV</span>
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
                  agentStyle: { ...prev.agentStyle, sourceLabel: e.target.value },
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
                  agentStyle: { ...prev.agentStyle, dotHex: e.target.value },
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
                  agentStyle: { ...prev.agentStyle, barHex: e.target.value },
                }))
              }
            />
            <span className="muted" style={{ fontSize: 10.5, marginLeft: 'auto' }}>
              联机生效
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
                  agentStyle: { ...prev.agentStyle, chipBgHex: e.target.value },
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
                  agentStyle: { ...prev.agentStyle, chipFgHex: e.target.value },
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
                  agentStyle: { ...prev.agentStyle, textTopHex: e.target.value },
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
                  agentStyle: { ...prev.agentStyle, textBottomHex: e.target.value },
                }))
              }
            />
          </div>

          <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
            <button
              className="btn xs primary"
              style={{ flex: 1 }}
              onClick={onPreviewAgentOnDevice}
            >
              <RefreshCw style={{ width: 11, height: 11 }} />
              推实机预览
            </button>
            <button className="btn xs" onClick={onClearAgentOnDevice}>
              恢复时钟
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
