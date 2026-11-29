import { useEffect, useRef, useState } from 'react';
import { Play, Plus, Square, Trash2, Volume2 } from 'lucide-react';
import { BUZZER_PRESETS, type BuzzerStepInput } from '@peekbit/protocol';

interface BuzzerLabCardProps {
  isConnected: boolean;
  onPlayOnDevice: (repeat: number, steps: BuzzerStepInput[]) => Promise<void>;
  onStopOnDevice: () => Promise<void>;
}

const DEFAULT_STEP: BuzzerStepInput = {
  startHz: 1000,
  endHz: 1000,
  dutyPermille: 300,
  durationMs: 120,
};

/**
 * 蜂鸣器调音台卡片（第三层级 · 实时测试面板，不写入 Flash）：
 * - 内置 6 组快捷提示音预设
 * - 支持最多 16 步频率/扫频/占空比/时长编排 + 1..5 次循环
 * - 支持浏览器 Web Audio 本地试听 + 0x57 实机无源蜂鸣器试播 / 静音停止
 */
export function BuzzerLabCard({
  isConnected,
  onPlayOnDevice,
  onStopOnDevice,
}: BuzzerLabCardProps) {
  const [repeat, setRepeat] = useState(1);
  const [steps, setSteps] = useState<BuzzerStepInput[]>(() =>
    BUZZER_PRESETS[0].steps.map((s) => ({ ...s })),
  );
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  const singleDurationMs = steps.reduce((acc, s) => acc + Math.max(0, s.durationMs), 0);
  const totalDurationMs = singleDurationMs * repeat;
  const overLimit = totalDurationMs > 15000;

  const stopWebAudio = () => {
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  };

  const previewInBrowser = () => {
    stopWebAudio();
    if (steps.length === 0) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      setStatusMsg('当前浏览器不支持 Web Audio 试听');
      return;
    }
    const ctx = new AudioCtx();
    audioCtxRef.current = ctx;

    let cursor = ctx.currentTime + 0.02;
    for (let r = 0; r < repeat; r++) {
      for (const step of steps) {
        const durSec = Math.max(0.005, step.durationMs / 1000);
        if (step.startHz >= 20 && step.dutyPermille > 0) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'square';
          const startFreq = Math.max(20, Math.min(20000, step.startHz));
          const endFreq = Math.max(20, Math.min(20000, step.endHz || step.startHz));
          osc.frequency.setValueAtTime(startFreq, cursor);
          if (endFreq !== startFreq) {
            osc.frequency.linearRampToValueAtTime(endFreq, cursor + durSec);
          }
          const vol = Math.min(0.18, (step.dutyPermille / 500) * 0.14);
          gain.gain.setValueAtTime(vol, cursor);
          gain.gain.setValueAtTime(0.0001, cursor + durSec);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(cursor);
          osc.stop(cursor + durSec + 0.005);
        }
        cursor += durSec;
      }
    }
    setStatusMsg(`浏览器试听中（总计 ${totalDurationMs} ms）`);
  };

  const handlePlayDevice = async () => {
    if (overLimit) {
      setStatusMsg('累计时长超过固件 15,000 ms 上限，请缩短时长或减少循环次数');
      return;
    }
    setBusy(true);
    setStatusMsg(null);
    try {
      await onPlayOnDevice(repeat, steps);
      setStatusMsg(`已下发实机蜂鸣器播放（${steps.length} 步 × ${repeat} 次）`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : '实机试播失败');
    } finally {
      setBusy(false);
    }
  };

  const handleStopAll = async () => {
    stopWebAudio();
    if (isConnected) {
      await onStopOnDevice();
    }
    setStatusMsg('已静音停止');
  };

  const updateStep = (index: number, patch: Partial<BuzzerStepInput>) => {
    setSteps((prev) => prev.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  };

  return (
    <div className="cfg" style={{ gap: 12 }}>
      <h5>
        <Volume2 className="ic" />
        蜂鸣器调音台
        <span className="muted">0x57 BUZZER_PLAY · 仅试听</span>
      </h5>

      {/* 快捷预设 */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {BUZZER_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className="btn xs"
            onClick={() => {
              setRepeat(preset.repeat);
              setSteps(preset.steps.map((s) => ({ ...s })));
              setStatusMsg(`已载入预设「${preset.name}」`);
            }}
          >
            {preset.name}
          </button>
        ))}
      </div>

      {/* 循环次数与总时长 */}
      <div className="cfg-row" style={{ flexWrap: 'wrap' }}>
        <span className="lb" style={{ minWidth: 'auto' }}>
          循环
        </span>
        <input
          type="number"
          min={1}
          max={5}
          value={repeat}
          style={{ width: 52, height: 24 }}
          onChange={(e) =>
            setRepeat(Math.max(1, Math.min(5, Number(e.target.value) || 1)))
          }
        />
        <span
          className="mono"
          style={{
            fontSize: 11,
            color: overLimit ? 'var(--danger, #ff5b5b)' : 'var(--muted)',
          }}
        >
          {steps.length}/16 步 · {totalDurationMs}/15000 ms
        </span>
        <button
          type="button"
          className="btn xs"
          style={{ marginLeft: 'auto' }}
          disabled={steps.length >= 16}
          onClick={() => setSteps((prev) => [...prev, { ...DEFAULT_STEP }])}
        >
          <Plus style={{ width: 11, height: 11 }} />
          添加步骤
        </button>
      </div>

      {/* 编曲步骤表 */}
      <div
        style={{
          display: 'grid',
          gap: 5,
          maxHeight: 210,
          overflow: 'auto',
          paddingRight: 2,
        }}
      >
        <div
          className="muted"
          style={{
            display: 'grid',
            gridTemplateColumns: '26px 1fr 1fr 1fr 1fr 24px',
            gap: 6,
            fontSize: 10.5,
            padding: '0 2px',
          }}
        >
          <span>#</span>
          <span>起始 Hz (0静音)</span>
          <span>结束 Hz (扫频)</span>
          <span>占空比 (‰)</span>
          <span>时长 (ms)</span>
          <span />
        </div>
        {steps.map((step, idx) => (
          <div
            key={idx}
            style={{
              display: 'grid',
              gridTemplateColumns: '26px 1fr 1fr 1fr 1fr 24px',
              gap: 6,
              alignItems: 'center',
            }}
          >
            <span className="mono muted" style={{ fontSize: 11, textAlign: 'center' }}>
              {String(idx + 1).padStart(2, '0')}
            </span>
            <input
              type="number"
              min={0}
              max={20000}
              step={20}
              value={step.startHz}
              style={{ height: 24, fontSize: 11.5 }}
              onChange={(e) =>
                updateStep(idx, { startHz: Math.max(0, Number(e.target.value) || 0) })
              }
            />
            <input
              type="number"
              min={0}
              max={20000}
              step={20}
              value={step.endHz}
              style={{ height: 24, fontSize: 11.5 }}
              onChange={(e) =>
                updateStep(idx, { endHz: Math.max(0, Number(e.target.value) || 0) })
              }
            />
            <input
              type="number"
              min={0}
              max={500}
              step={20}
              value={step.dutyPermille}
              style={{ height: 24, fontSize: 11.5 }}
              onChange={(e) =>
                updateStep(idx, {
                  dutyPermille: Math.max(0, Math.min(500, Number(e.target.value) || 0)),
                })
              }
            />
            <input
              type="number"
              min={10}
              max={5000}
              step={10}
              value={step.durationMs}
              style={{ height: 24, fontSize: 11.5 }}
              onChange={(e) =>
                updateStep(idx, {
                  durationMs: Math.max(10, Math.min(5000, Number(e.target.value) || 10)),
                })
              }
            />
            <button
              type="button"
              className="btn xs ghost"
              title="删除此步"
              disabled={steps.length <= 1}
              onClick={() => setSteps((prev) => prev.filter((_, i) => i !== idx))}
              style={{ width: 24, height: 24, padding: 0, display: 'grid', placeItems: 'center' }}
            >
              <Trash2 style={{ width: 11, height: 11 }} />
            </button>
          </div>
        ))}
      </div>

      {/* 操作栏 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 'auto', flexWrap: 'wrap' }}>
        {statusMsg && (
          <span className="muted" style={{ fontSize: 11.5, marginRight: 'auto' }}>
            {statusMsg}
          </span>
        )}
        <button
          type="button"
          className="btn xs ghost"
          style={{ marginLeft: statusMsg ? 0 : 'auto' }}
          onClick={() => void handleStopAll()}
        >
          <Square style={{ width: 11, height: 11 }} />
          静音停止
        </button>
        <button type="button" className="btn xs" onClick={previewInBrowser}>
          <Volume2 style={{ width: 12, height: 12 }} />
          浏览器试听
        </button>
        <button
          type="button"
          className="btn xs primary"
          disabled={!isConnected || busy || overLimit || steps.length === 0}
          onClick={() => void handlePlayDevice()}
          title={isConnected ? '通过 0x57 下发到实机无源蜂鸣器播放' : '请先连接实机串口'}
        >
          <Play style={{ width: 11, height: 11 }} />
          {busy ? '下发中…' : '实机试播 (0x57)'}
        </button>
      </div>
    </div>
  );
}
