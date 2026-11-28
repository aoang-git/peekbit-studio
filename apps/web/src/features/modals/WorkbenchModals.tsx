import { useState } from 'react';
import {
  Box,
  Check,
  Download,
  Info,
  ShieldCheck,
  Terminal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { BoardRegistry, type BoardManifest } from '@peekbit/protocol';
import { DeviceCase } from '@/components/DeviceCase';
import { PixelSprite } from '@/components/PixelSprite';
import { ScreenPreview } from '@/components/ScreenPreview';
import type { AppearanceConfig, FontSlotItem, MediaSlotItem } from '@/types/workbench';

const FONT_CHOICES = [
  { name: 'Chakra Petch', ff: "'Chakra Petch'", by: '官方 · 默认' },
  { name: 'Rajdhani', ff: "'Rajdhani'", by: '官方' },
  { name: 'Orbitron', ff: "'Orbitron'", by: '几何宽体' },
  { name: 'Silkscreen', ff: "'Silkscreen'", by: '像素点阵' },
  { name: 'Saira Condensed', ff: "'Saira Condensed'", by: '紧凑高字' },
  { name: 'JetBrains Mono', ff: "'JetBrains Mono'", by: '等宽代码' },
];

export function DownloadsModal({
  open,
  onClose,
  onPlaceholderClick,
}: {
  open: boolean;
  onClose: () => void;
  onPlaceholderClick: (msg: string) => void;
}) {
  if (!open) return null;
  const barBoard = BoardRegistry.requireById('bar-279');

  return (
    <div
      className="modal-wrap"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal lg">
        <div className="m-head">
          <div>
            <div className="eyebrow">Downloads</div>
            <h3>资源下载 · 本地后台伴侣与 3D 外壳模型</h3>
          </div>
          <button className="btn icon" style={{ marginLeft: 'auto' }} onClick={onClose}>
            <X className="ic" />
          </button>
        </div>

        <div className="m-body" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '11px 14px',
              borderRadius: 12,
              background: 'rgba(245,165,36,0.1)',
              border: '1px solid rgba(245,165,36,0.28)',
              fontSize: 12.5,
            }}
          >
            <Info style={{ width: 16, height: 16, color: 'var(--warn)', flex: 'none' }} />
            <span>
              此处仅提供桌面端常驻后台与外壳 STL，不提供固件。固件请在左侧「01 · 硬件选择」中按设备型号刷入。
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 340px',
              gap: 20,
              border: '1px solid var(--line)',
              borderRadius: 16,
              padding: 18,
              background: 'var(--panel-2)',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div
                  style={{
                    width: 46,
                    height: 46,
                    borderRadius: 12,
                    display: 'grid',
                    placeItems: 'center',
                    background: 'linear-gradient(140deg,#ff7a3f,#e43f0c)',
                    color: '#fff',
                  }}
                >
                  <Terminal style={{ width: 22, height: 22 }} />
                </div>
                <div>
                  <h4 className="mono" style={{ fontSize: 16 }}>
                    PeekBit Daemon（Windows）
                  </h4>
                  <p className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                    .NET 10 轻量化常驻后台 · 规划于第二阶段发布
                  </p>
                </div>
              </div>

              <ul
                style={{
                  margin: '14px 0',
                  padding: 0,
                  listStyle: 'none',
                  display: 'grid',
                  gap: 8,
                  fontSize: 12.5,
                  color: 'var(--text-2)',
                }}
              >
                <li style={{ display: 'flex', gap: 8 }}>
                  <Check style={{ width: 15, height: 15, color: 'var(--ok)', flex: 'none' }} />
                  消费 Agent_Status_Runtime SSE 与外部 PC 监控（LHM / AIDA64），实时推送小屏
                </li>
                <li style={{ display: 'flex', gap: 8 }}>
                  <Check style={{ width: 15, height: 15, color: 'var(--ok)', flex: 'none' }} />
                  提供 127.0.0.1:17307 本地桥接，网页端与常驻后台共享串口不冲突
                </li>
                <li style={{ display: 'flex', gap: 8 }}>
                  <Check style={{ width: 15, height: 15, color: 'var(--ok)', flex: 'none' }} />
                  USB 自动发现与休眠唤醒重连、开机自动校时
                </li>
              </ul>

              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button
                  className="btn primary"
                  onClick={() => onPlaceholderClick('PeekBit Daemon 将在第二阶段提供安装包下载')}
                >
                  <Download className="ic" />
                  下载安装版（开发中）
                </button>
              </div>
            </div>

            <div
              style={{
                borderRadius: 14,
                overflow: 'hidden',
                background: '#15171b',
                border: '1px solid #2a2e36',
                padding: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                alignSelf: 'start',
              }}
            >
              <div className="mono" style={{ fontSize: 11, color: '#9ca3af' }}>
                PeekBit Daemon · 托盘推送预览
              </div>
              <div className="scr-frame bar">
                <ScreenPreview
                  board={barBoard}
                  timeText="010715"
                  modeOverride="agent"
                  override={{ av: 'face' }}
                />
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
            <Box style={{ width: 16, height: 16, color: 'var(--accent)' }} />
            3D 打印外壳 STL（占位）
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
            {[
              { name: 'BAR 前壳 · 倒角款', file: 'bar_front_v3.stl', size: '1.2 MB' },
              { name: 'BAR 后盖 · 卡扣', file: 'bar_back_v3.stl', size: '0.6 MB' },
              { name: 'Mini 方壳', file: 'mini_case_v2.stl', size: '1.5 MB' },
              { name: '桌面支架', file: 'desk_stand_v1.stl', size: '0.5 MB' },
            ].map((stl) => (
              <div
                key={stl.file}
                style={{
                  border: '1px solid var(--line)',
                  borderRadius: 12,
                  padding: 12,
                  background: 'var(--panel-2)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 13 }}>{stl.name}</div>
                <div className="mono muted" style={{ fontSize: 11 }}>
                  {stl.file} · {stl.size}
                </div>
                <button
                  className="btn xs"
                  style={{ marginTop: 6, alignSelf: 'flex-start' }}
                  onClick={() => onPlaceholderClick(`STL 文件 ${stl.file} 暂为占位`)}
                >
                  <Download style={{ width: 12, height: 12 }} />
                  下载
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function SlotEditorModal({
  open,
  slotIndex,
  slot,
  board,
  timeText,
  onClose,
  onSaveSlot,
  onClearSlot,
}: {
  open: boolean;
  slotIndex: number;
  slot: MediaSlotItem | undefined;
  board: BoardManifest;
  timeText: string;
  onClose: () => void;
  onSaveSlot: (idx: number, item: MediaSlotItem) => void;
  onClearSlot: (idx: number) => void;
}) {
  if (!open) return null;

  return (
    <div
      className="modal-wrap"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal">
        <div className="m-head">
          <div>
            <div className="eyebrow">Slot Editor · SGPK v3</div>
            <h3>
              图片编辑 · 槽位 #{String(slotIndex + 1).padStart(2, '0')}
              {slot ? (slot.gif ? ' · GIF' : ' · 静图') : ' · 空槽位'}
            </h3>
          </div>
          <button className="btn icon" style={{ marginLeft: 'auto' }} onClick={onClose}>
            <X className="ic" />
          </button>
        </div>

        <div
          className="m-body"
          style={{ display: 'grid', gridTemplateColumns: '1fr 290px', gap: 20 }}
        >
          <div
            style={{
              height: 300,
              borderRadius: 14,
              background: '#16181d',
              border: '1px solid var(--line)',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <div
              style={{
                width: 180,
                height: 180,
                borderRadius: 12,
                background: slot?.kind === 'grad' ? slot.gradient : '#090a0c',
                display: 'grid',
                placeItems: 'center',
                padding: 26,
              }}
            >
              {slot?.kind === 'spr' && slot.sprite ? (
                <PixelSprite name={slot.sprite} override={slot.override} />
              ) : slot?.kind === 'grad' ? null : (
                <div
                  className="face"
                  style={{
                    width: '100%',
                    ['--face' as string]: slot?.color ?? '#e7e7e8',
                  }}
                />
              )}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700 }}>设备预览</div>
            <div className="scr-frame bar">
              <ScreenPreview
                board={board}
                timeText={timeText}
                modeOverride="face"
                override={{
                  av: slot?.kind === 'spr' && slot.sprite ? slot.sprite : 'face',
                }}
              />
            </div>
            <p className="muted" style={{ fontSize: 12, lineHeight: 1.6 }}>
              完整 16 色量化与 SGPK v3 行级 4bpp RLE 压缩上传将在第二阶段接入；当前可先在本地槽位预览与管理排版。
            </p>
          </div>
        </div>

        <div className="m-foot">
          <button
            className="btn ghost danger"
            onClick={() => {
              onClearSlot(slotIndex);
              onClose();
            }}
          >
            <Trash2 className="ic" />
            清空槽位
          </button>
          <span className="spacer" />
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button
            className="btn primary"
            onClick={() => {
              onSaveSlot(slotIndex, slot ?? { kind: 'face', color: '#e7e7e8' });
              onClose();
            }}
          >
            <Check className="ic" />
            保存槽位
          </button>
        </div>
      </div>
    </div>
  );
}

export function FontTunerModal({
  open,
  slotIndex,
  currentFont,
  board,
  config,
  timeText,
  onClose,
  onApply,
}: {
  open: boolean;
  slotIndex: number;
  currentFont: string;
  board: BoardManifest;
  config: AppearanceConfig;
  timeText: string;
  onClose: () => void;
  onApply: (slotIndex: number, name: string, ff: string) => void;
}) {
  const [selectedFf, setSelectedFf] = useState(currentFont || "'Orbitron'");
  if (!open) return null;

  const selectedObj =
    FONT_CHOICES.find((x) => x.ff === selectedFf) ?? FONT_CHOICES[0];

  return (
    <div
      className="modal-wrap"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal lg">
        <div className="m-head">
          <div>
            <div className="eyebrow">Font Tuner · SFNT v2</div>
            <h3>自定义字体槽 #{slotIndex - 1}</h3>
          </div>
          <button className="btn icon" style={{ marginLeft: 'auto' }} onClick={onClose}>
            <X className="ic" />
          </button>
        </div>

        <div
          className="m-body"
          style={{ display: 'grid', gridTemplateColumns: '1fr 310px', gap: 20 }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div
              style={{
                borderRadius: 14,
                background: '#050506',
                padding: '28px 20px',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <div
                style={{
                  fontFamily: selectedFf,
                  fontSize: 88,
                  fontWeight: 700,
                  lineHeight: 1,
                  color: '#fff',
                }}
              >
                01:48
              </div>
              <small className="mono muted" style={{ marginTop: 10 }}>
                {selectedObj.name.toUpperCase()} · SFNT v2 (5,740 B)
              </small>
            </div>

            <div className="scr-frame bar">
              <ScreenPreview
                board={board}
                timeText={timeText}
                config={config}
                override={{ sf: selectedFf }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 12, fontWeight: 700 }}>选择预览字体</div>
            <div style={{ display: 'grid', gap: 6 }}>
              {FONT_CHOICES.map((f) => (
                <button
                  key={f.ff}
                  onClick={() => setSelectedFf(f.ff)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '8px 10px',
                    borderRadius: 10,
                    border:
                      f.ff === selectedFf
                        ? '1px solid var(--accent)'
                        : '1px solid var(--line-2)',
                    background:
                      f.ff === selectedFf ? 'var(--accent-soft)' : 'var(--panel-2)',
                    textAlign: 'left',
                  }}
                >
                  <b style={{ fontFamily: f.ff, fontSize: 20, width: 64 }}>0148</b>
                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 600 }}>{f.name}</div>
                    <div className="muted" style={{ fontSize: 11 }}>
                      {f.by}
                    </div>
                  </div>
                </button>
              ))}
            </div>
            <div
              style={{
                marginTop: 6,
                border: '1.5px dashed var(--line-2)',
                borderRadius: 12,
                padding: 12,
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                fontSize: 12,
                color: 'var(--muted)',
              }}
            >
              <Upload style={{ width: 18, height: 18, color: 'var(--accent)' }} />
              <span>TTF → SFNT v2 点阵光栅化将在第二阶段接入</span>
            </div>
          </div>
        </div>

        <div className="m-foot">
          <span className="spacer" />
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <button
            className="btn primary"
            onClick={() => {
              onApply(slotIndex, selectedObj.name, selectedObj.ff);
              onClose();
            }}
          >
            <Check className="ic" />
            应用到槽位
          </button>
        </div>
      </div>
    </div>
  );
}

export function ShareModal({
  open,
  board,
  config,
  fontSlots,
  mediaSlots,
  timeText,
  onClose,
  onDownloadLocal,
  onPublishPlaceholder,
}: {
  open: boolean;
  board: BoardManifest;
  config: AppearanceConfig;
  fontSlots: FontSlotItem[];
  mediaSlots: MediaSlotItem[];
  timeText: string;
  onClose: () => void;
  onDownloadLocal: (title: string, desc: string) => void;
  onPublishPlaceholder: (title: string) => void;
}) {
  const [title, setTitle] = useState('橙色工位 · 我的配色');
  const [desc, setDesc] = useState('本机配置区导出，可整包导入或拆解混搭到任意槽位。');
  const [inclStyle, setInclStyle] = useState(true);
  const [inclFonts, setInclFonts] = useState(true);
  const [inclMedia, setInclMedia] = useState(true);

  if (!open) return null;
  const uiMeta = BoardRegistry.getUiMeta(board);

  return (
    <div
      className="modal-wrap"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal md">
        <div className="m-head">
          <div>
            <div className="eyebrow">Share & Backup · .pbtheme v1</div>
            <h3>分享或导出本机配置包</h3>
          </div>
          <button className="btn icon" style={{ marginLeft: 'auto' }} onClick={onClose}>
            <X className="ic" />
          </button>
        </div>

        <div
          className="m-body"
          style={{ display: 'grid', gridTemplateColumns: '1fr 310px', gap: 20 }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-2)' }}>
                配置包标题
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-2)' }}>
                简介说明
              </label>
              <textarea
                rows={2}
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-2)' }}>
                包含内容（社区支持整包预览，也支持单项自由混搭）
              </label>
              <div style={{ display: 'grid', gap: 6 }}>
                <label className="sw">
                  <input
                    type="checkbox"
                    checked={inclStyle}
                    onChange={(e) => setInclStyle(e.target.checked)}
                  />
                  <span />
                  时钟颜色 / 标签 / 动画 / 亮度参数
                </label>
                <label className="sw">
                  <input
                    type="checkbox"
                    checked={inclFonts}
                    onChange={(e) => setInclFonts(e.target.checked)}
                  />
                  <span />
                  字体槽配置（{fontSlots.filter((f) => f.ff).length} 个已配置）
                </label>
                <label className="sw">
                  <input
                    type="checkbox"
                    checked={inclMedia}
                    onChange={(e) => setInclMedia(e.target.checked)}
                  />
                  <span />
                  图片 / GIF 槽位（{mediaSlots.length} / 32 槽）
                </label>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div
              style={{
                borderRadius: 12,
                padding: 12,
                background: 'var(--accent-soft)',
                border: '1px solid color-mix(in srgb, var(--accent) 30%, transparent)',
                fontSize: 12,
                lineHeight: 1.55,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontWeight: 700,
                  color: 'var(--accent)',
                  marginBottom: 4,
                }}
              >
                <ShieldCheck style={{ width: 15, height: 15 }} />
                已自动识别适用硬件
              </div>
              目标板卡 <span className="mono">{board.boardId}</span>（{uiMeta.shortName}），采用纯语义{' '}
              <span className="mono">.pbtheme v1</span> 格式，不含裸 Flash 镜像。
            </div>

            <div
              style={{
                borderRadius: 14,
                padding: 16,
                background: 'radial-gradient(100% 100% at 50% 0, var(--stage-a), var(--stage-b))',
                border: '1px solid var(--line)',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <DeviceCase board={board} caseColor={uiMeta.defaultCaseColor}>
                <ScreenPreview board={board} timeText={timeText} config={config} />
              </DeviceCase>
            </div>
          </div>
        </div>

        <div className="m-foot">
          <span className="muted" style={{ fontSize: 12 }}>
            社区后端接入前，可先导出本地 .pbtheme 文件备份或互传
          </span>
          <span className="spacer" />
          <button
            className="btn"
            onClick={() => {
              onDownloadLocal(title, desc);
              onClose();
            }}
          >
            <Download className="ic" />
            保存为 .pbtheme
          </button>
          <button
            className="btn primary"
            onClick={() => {
              onPublishPlaceholder(title);
              onClose();
            }}
          >
            <Upload className="ic" />
            发布到社区（占位）
          </button>
        </div>
      </div>
    </div>
  );
}
