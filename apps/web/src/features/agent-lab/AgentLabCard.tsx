import { Bot, Plus, RefreshCw, X } from 'lucide-react';
import {
  UFW1_FEATURES,
  type DeviceFontCharsetInfo,
} from '@peekbit/protocol';
import { validateCustomTextByCharset } from '@/lib/fontCharset';
import type {
  AgentStatusVisual,
  AgentTestChip,
  AppearanceConfig,
} from '@/types/workbench';

interface AgentLabCardProps {
  features: number;
  config: AppearanceConfig;
  fontCharset: DeviceFontCharsetInfo | null;
  isConnected: boolean;
  onChangeConfig: (updater: (prev: AppearanceConfig) => AppearanceConfig) => void;
  onPreviewAgentOnDevice: () => void;
  onClearAgentOnDevice: () => void;
}

interface AgentTestPreset {
  id: string;
  label: string;
  style: AgentStatusVisual;
}

const AGENT_TEST_PRESETS: readonly AgentTestPreset[] = [
  {
    id: 'working',
    label: '工作中',
    style: {
      stateId: 1,
      statusTitle: '工作中',
      sourceLabel: 'Codex',
      dotHex: '#58b4ff',
      chipBgHex: '#21252b',
      chipFgHex: '#ffffff',
      barHex: '#45b7ff',
      textTopHex: '#ffffff',
      textBottomHex: '#86d2ff',
      customChips: [
        { iconKind: 1, text: 'Codex', bgHex: '#21252b', fgHex: '#ffffff', accentHex: '#58b4ff' },
        { iconKind: 2, text: '15s', bgHex: '#21252b', fgHex: '#ffffff', accentHex: '#86d2ff' },
      ],
    },
  },
  {
    id: 'confirm',
    label: '需要确认',
    style: {
      stateId: 2,
      statusTitle: '需要确认',
      sourceLabel: 'Claude',
      dotHex: '#ffb020',
      chipBgHex: '#2c2416',
      chipFgHex: '#ffe4b5',
      barHex: '#ffb020',
      textTopHex: '#fff5d6',
      textBottomHex: '#ffb020',
      customChips: [
        { iconKind: 1, text: 'Claude', bgHex: '#2c2416', fgHex: '#ffe4b5', accentHex: '#ffb020' },
        { iconKind: 0, text: '2任务', bgHex: '#3a2b12', fgHex: '#ffd166', accentHex: '#ffb020' },
        { iconKind: 2, text: '01:08', bgHex: '#21252b', fgHex: '#ffffff', accentHex: '#ffb020' },
      ],
    },
  },
  {
    id: 'done',
    label: '已完成',
    style: {
      stateId: 3,
      statusTitle: '已完成',
      sourceLabel: 'Gemini',
      dotHex: '#22c55e',
      chipBgHex: '#17291f',
      chipFgHex: '#dcfce7',
      barHex: '#22c55e',
      textTopHex: '#ffffff',
      textBottomHex: '#4ade80',
      customChips: [
        { iconKind: 1, text: 'Gemini', bgHex: '#17291f', fgHex: '#dcfce7', accentHex: '#22c55e' },
        { iconKind: 0, text: '3步', bgHex: '#1e293b', fgHex: '#e2e8f0', accentHex: '#22c55e' },
      ],
    },
  },
  {
    id: 'failed',
    label: '执行失败',
    style: {
      stateId: 4,
      statusTitle: '执行失败',
      sourceLabel: 'Cursor',
      dotHex: '#ef4444',
      chipBgHex: '#2f191b',
      chipFgHex: '#fee2e2',
      barHex: '#ef4444',
      textTopHex: '#ffffff',
      textBottomHex: '#f87171',
      customChips: [
        { iconKind: 1, text: 'Cursor', bgHex: '#2f191b', fgHex: '#fee2e2', accentHex: '#ef4444' },
        { iconKind: 0, text: '中断', bgHex: '#3f1d22', fgHex: '#fca5a5', accentHex: '#ef4444' },
      ],
    },
  },
];

function ensureChips(agent: AgentStatusVisual): AgentTestChip[] {
  if (agent.customChips && agent.customChips.length > 0) {
    return agent.customChips.slice(0, 3);
  }
  return [
    {
      iconKind: 1,
      text: agent.sourceLabel || 'Codex',
      bgHex: agent.chipBgHex,
      fgHex: agent.chipFgHex,
      accentHex: agent.dotHex,
    },
    {
      iconKind: 2,
      text: '15s',
      bgHex: agent.chipBgHex,
      fgHex: agent.chipFgHex,
      accentHex: agent.chipFgHex,
    },
  ];
}

export function AgentLabCard({
  features,
  config,
  fontCharset,
  isConnected,
  onChangeConfig,
  onPreviewAgentOnDevice,
  onClearAgentOnDevice,
}: AgentLabCardProps) {
  const agent = config.agentStyle;
  const chips = ensureChips(agent);
  const supportsCustomTlv =
    (features & UFW1_FEATURES.UTF8_CHARSET_AND_AGENT_CUSTOM) !== 0 &&
    (fontCharset === null || fontCharset.supported);

  const titleError = validateCustomTextByCharset(
    agent.statusTitle,
    fontCharset,
    'status',
    24,
  );
  const chipErrors = chips.map((c) =>
    validateCustomTextByCharset(c.text, fontCharset, 'label', 28),
  );
  const hasValidationError = Boolean(titleError || chipErrors.some(Boolean));

  const patchAgent = (
    updater: (prev: AgentStatusVisual, prevChips: AgentTestChip[]) => AgentStatusVisual,
  ) => {
    onChangeConfig((prev) => {
      const nextAgent = updater(prev.agentStyle, ensureChips(prev.agentStyle));
      const firstChip = nextAgent.customChips?.[0];
      return {
        ...prev,
        previewScreen: 'agent',
        agentStyle: {
          ...nextAgent,
          // 同步旧字段，保证未启用 TLV 0x07/0x08 的旧固件也能回退到对应主色与来源名
          sourceLabel: firstChip?.text || nextAgent.sourceLabel,
          dotHex: firstChip?.accentHex || nextAgent.dotHex,
          chipBgHex: firstChip?.bgHex || nextAgent.chipBgHex,
          chipFgHex: firstChip?.fgHex || nextAgent.chipFgHex,
        },
      };
    });
  };

  return (
    <div className="cfg" style={{ gap: 8 }}>
      <h5>
        <Bot className="ic" />
        Agent 视觉测试
        <span className="muted">
          {supportsCustomTlv ? '0x60 TLV 0x07/0x08 · 仅测试' : '0x60 TLV · 兼容模式'}
        </span>
      </h5>

      {/* 一键测试预设 */}
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
        {AGENT_TEST_PRESETS.map((preset) => {
          const active =
            (agent.stateId ?? 1) === preset.style.stateId &&
            agent.statusTitle === preset.style.statusTitle;
          return (
            <button
              key={preset.id}
              type="button"
              className={`btn xs ${active ? 'primary' : ''}`}
              style={{ height: 22, padding: '0 8px', fontSize: 10.5 }}
              onClick={() =>
                patchAgent(() => ({
                  ...preset.style,
                  customChips: preset.style.customChips?.map((c) => ({ ...c })),
                }))
              }
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* 左下主状态字 + 渐变色 + 提示条色 */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        <div className="cfg-row" style={{ gap: 5 }}>
          <span className="lb" style={{ minWidth: 44 }}>
            状态字
          </span>
          <input
            type="text"
            placeholder="主状态标题（如：思考中 / WORK）"
            value={agent.statusTitle}
            style={{
              flex: 1,
              minWidth: 0,
              height: 24,
              fontSize: 11.5,
              borderColor: titleError ? 'var(--danger, #e5484d)' : undefined,
            }}
            onChange={(e) => {
              const val = e.target.value;
              patchAgent((prev) => ({ ...prev, statusTitle: val }));
            }}
          />
          <input
            type="color"
            value={agent.textTopHex}
            title="主字顶部色 (TLV 0x05)"
            onChange={(e) => {
              const hex = e.target.value;
              patchAgent((prev) => ({ ...prev, textTopHex: hex }));
            }}
          />
          <input
            type="color"
            value={agent.textBottomHex}
            title="主字底部色 (TLV 0x05)"
            onChange={(e) => {
              const hex = e.target.value;
              patchAgent((prev) => ({ ...prev, textBottomHex: hex }));
            }}
          />
          <input
            type="color"
            value={agent.barHex}
            title="底部提示条色 (TLV 0x04)"
            onChange={(e) => {
              const hex = e.target.value;
              patchAgent((prev) => ({ ...prev, barHex: hex }));
            }}
          />
        </div>
        {titleError && (
          <div style={{ fontSize: 10.5, color: 'var(--danger, #e5484d)', paddingLeft: 49 }}>
            {titleError}
          </div>
        )}
      </div>

      {/* 右侧自定义胶囊（1..3 颗） */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 5,
          paddingTop: 4,
          borderTop: '1px dashed var(--line-2)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span className="muted" style={{ fontSize: 10.5 }}>
            右侧胶囊（{chips.length}/3）
          </span>
          {chips.length < 3 && (
            <button
              type="button"
              className="btn xs ghost"
              style={{ height: 20, padding: '0 6px', fontSize: 10 }}
              onClick={() =>
                patchAgent((prev, prevChips) => ({
                  ...prev,
                  customChips: [
                    ...prevChips,
                    {
                      iconKind: 0,
                      text: '2任务',
                      bgHex: '#21252b',
                      fgHex: '#ffffff',
                      accentHex: '#58b4ff',
                    },
                  ],
                }))
              }
            >
              <Plus style={{ width: 10, height: 10 }} />
              添加胶囊
            </button>
          )}
        </div>

        {chips.map((chip, idx) => {
          const err = chipErrors[idx];
          return (
            <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <div className="cfg-row" style={{ minHeight: 24, gap: 4 }}>
                <select
                  value={chip.iconKind}
                  title="胶囊前缀图标"
                  style={{ height: 24, width: 52, fontSize: 10.5, padding: '0 2px' }}
                  onChange={(e) => {
                    const iconKind = Number(e.target.value) as 0 | 1 | 2;
                    patchAgent((prev, prevChips) => ({
                      ...prev,
                      customChips: prevChips.map((c, i) =>
                        i === idx ? { ...c, iconKind } : c,
                      ),
                    }));
                  }}
                >
                  <option value={1}>● 点</option>
                  <option value={2}>◷ 时</option>
                  <option value={0}>无</option>
                </select>
                <input
                  type="text"
                  placeholder={`胶囊 #${idx + 1}`}
                  value={chip.text}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    height: 24,
                    fontSize: 11,
                    padding: '0 6px',
                    borderColor: err ? 'var(--danger, #e5484d)' : undefined,
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    patchAgent((prev, prevChips) => ({
                      ...prev,
                      customChips: prevChips.map((c, i) =>
                        i === idx ? { ...c, text: val } : c,
                      ),
                    }));
                  }}
                />
                <input
                  type="color"
                  value={chip.bgHex}
                  title="胶囊底色"
                  onChange={(e) => {
                    const hex = e.target.value;
                    patchAgent((prev, prevChips) => ({
                      ...prev,
                      customChips: prevChips.map((c, i) =>
                        i === idx ? { ...c, bgHex: hex } : c,
                      ),
                    }));
                  }}
                />
                <input
                  type="color"
                  value={chip.fgHex}
                  title="胶囊字色"
                  onChange={(e) => {
                    const hex = e.target.value;
                    patchAgent((prev, prevChips) => ({
                      ...prev,
                      customChips: prevChips.map((c, i) =>
                        i === idx ? { ...c, fgHex: hex } : c,
                      ),
                    }));
                  }}
                />
                {chip.iconKind !== 0 && (
                  <input
                    type="color"
                    value={chip.accentHex}
                    title="图标强调色"
                    onChange={(e) => {
                      const hex = e.target.value;
                      patchAgent((prev, prevChips) => ({
                        ...prev,
                        customChips: prevChips.map((c, i) =>
                          i === idx ? { ...c, accentHex: hex } : c,
                        ),
                      }));
                    }}
                  />
                )}
                {chips.length > 1 && (
                  <button
                    type="button"
                    className="btn xs ghost"
                    title="删除此胶囊"
                    style={{ width: 20, height: 20, padding: 0 }}
                    onClick={() =>
                      patchAgent((prev, prevChips) => ({
                        ...prev,
                        customChips: prevChips.filter((_, i) => i !== idx),
                      }))
                    }
                  >
                    <X style={{ width: 10, height: 10 }} />
                  </button>
                )}
              </div>
              {err && (
                <div style={{ fontSize: 10, color: 'var(--danger, #e5484d)', paddingLeft: 56 }}>
                  {err}
                </div>
              )}
            </div>
          );
        })}

        {!supportsCustomTlv && (
          <div className="muted" style={{ fontSize: 10, lineHeight: 1.4 }}>
            当前固件未启用 TLV 0x07/0x08，推实机将自动回退为默认标题与来源/计时双胶囊。
          </div>
        )}
      </div>

      {/* 推送 / 恢复 */}
      <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
        <button
          type="button"
          className="btn xs primary"
          style={{ flex: 1 }}
          disabled={hasValidationError}
          title={
            hasValidationError
              ? '请先修正超出字库支持范围的字符'
              : isConnected
                ? '通过 0x60 TLV 向实机推送 15 秒测试画面'
                : '请先连接实机'
          }
          onClick={onPreviewAgentOnDevice}
        >
          <RefreshCw style={{ width: 11, height: 11 }} />
          推实机测试 (15s)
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
  );
}
