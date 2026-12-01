import { useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  Cpu,
  Download,
  RefreshCw,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { BoardRegistry, type BoardManifest } from '@peekbit/protocol';
import { DeviceCase } from '@/components/DeviceCase';
import { ScreenPreview } from '@/components/ScreenPreview';
import type { FirmwareCatalogItem } from '@/services/cloud/types';
import type { DeviceSessionState } from '@/services/device/useDeviceSession';

interface HardwarePanelProps {
  selectedBoard: BoardManifest | null;
  timeText: string;
  firmwares: FirmwareCatalogItem[];
  session: DeviceSessionState;
  onSelectBoard: (board: BoardManifest) => void;
  onBack: () => void;
  onReconnectSerial: () => void;
  onConfirmBootPort: () => void;
  onCancelBootPort: () => void;
  onExitBootloader: () => void;
  onFlashLocalUfs2: (file: File) => void;
  onFirmwarePlaceholderClick: (fw: FirmwareCatalogItem) => void;
}

export function HardwarePanel({
  selectedBoard,
  timeText,
  firmwares,
  session,
  onSelectBoard,
  onBack,
  onReconnectSerial,
  onConfirmBootPort,
  onCancelBootPort,
  onExitBootloader,
  onFlashLocalUfs2,
  onFirmwarePlaceholderClick,
}: HardwarePanelProps) {
  const boards = BoardRegistry.getAll();
  const [vanishingId, setVanishingId] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handlePickBoard = (board: BoardManifest) => {
    if (vanishingId) return;
    setVanishingId(board.boardId);
    setTimeout(() => {
      setVanishingId(null);
      onSelectBoard(board);
    }, 220);
  };

  const handleFileSelected = (file: File | undefined) => {
    if (!file) return;
    onFlashLocalUfs2(file);
  };

  if (!selectedBoard) {
    return (
      <section className="panel fw">
        <div className="fw-view">
          <div className="panel-head">
            <div>
              <div className="eyebrow">01 · Hardware</div>
              <h2>硬件选择</h2>
            </div>
          </div>
          <div className="scroll pad">
            <div className="dev-list">
              {boards.map((board) => {
                const uiMeta = BoardRegistry.getUiMeta(board);
                const isVanish = vanishingId !== null && vanishingId !== board.boardId;
                return (
                  <div
                    key={board.boardId}
                    className={`dev-item${isVanish ? ' vanish' : ''}`}
                    onClick={() => handlePickBoard(board)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') handlePickBoard(board);
                    }}
                  >
                    <DeviceCase board={board} caseColor={uiMeta.defaultCaseColor}>
                      <ScreenPreview board={board} timeText={timeText} />
                    </DeviceCase>
                    <span className="dev-spec">{uiMeta.specLabel}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    );
  }

  const uiMeta = BoardRegistry.getUiMeta(selectedBoard);
  const isConnected = session.status === 'connected';
  const isBootloader = session.handshake?.isBootloader ?? false;
  const detectedFwId = session.handshake?.detectedFirmwareId;
  const hasMatchedFw =
    Boolean(detectedFwId) &&
    firmwares.some((f) => f.firmwareId === detectedFwId || f.id === detectedFwId);

  return (
    <section className="panel fw">
      <div className="fw-view">
        <div className="panel-head fw-detail-head">
          <button className="btn icon" onClick={onBack} title="返回硬件选择">
            <ChevronLeft className="ic" />
          </button>
          <div className={`dd-thumb ${uiMeta.isWideBar ? 'bar' : 'sq'}`}>
            <DeviceCase board={selectedBoard} caseColor={uiMeta.defaultCaseColor}>
              <ScreenPreview board={selectedBoard} timeText="014829" />
            </DeviceCase>
          </div>
          <div className="dd-title">
            <div className="eyebrow">{uiMeta.specLabel}</div>
            <h2>{uiMeta.shortName}</h2>
          </div>
        </div>

        <div className="fw-status">
          <i className={`dot ${isConnected ? 'ok pulse' : 'warn'}`} />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {session.statusText}
          </span>
          <button className="btn xs ghost" onClick={onReconnectSerial}>
            {isConnected ? '切换串口' : '连接串口'}
          </button>
        </div>

        <div className="scroll pad fw-scroll-body">
          {isBootloader && (
            <div
              className="ufs2-drop"
              style={{
                marginTop: 0,
                marginBottom: 12,
                borderColor: 'var(--warn)',
                background: 'rgba(245,165,36,0.08)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 12.5 }}>
                  <ShieldAlert className="ic" style={{ color: 'var(--warn)' }} />
                  检测到纯 Bootloader 救砖恢复态
                </div>
                <button className="btn xs" onClick={onExitBootloader} title="发送 RUN_APP 退出 Bootloader">
                  返回应用
                </button>
              </div>
              <p className="muted" style={{ fontSize: 12, lineHeight: 1.5 }}>
                可直接拖入下方官方签名 .ufs2 固件包发起恢复，由 Bootloader 硬件验签与容量门控兜底安全。
              </p>
            </div>
          )}

          <div className="fw-sec-head">
            <Cpu style={{ width: 13, height: 13 }} />
            <span>在线官方固件</span>
            <em>{firmwares.length} 个可用</em>
          </div>

          {firmwares.length > 0 ? (
            <div className="fw-cards">
              {firmwares.map((fw, idx) => {
                const isCurrent =
                  isConnected &&
                  !isBootloader &&
                  (hasMatchedFw
                    ? fw.firmwareId === detectedFwId || fw.id === detectedFwId
                    : idx === 0);
                const sizeKb =
                  fw.fileSize && fw.fileSize > 0
                    ? `${(fw.fileSize / 1024).toFixed(0)} KB`
                    : null;

                return (
                  <div
                    key={fw.id}
                    className={`fw-card${isCurrent ? ' current' : ''}`}
                  >
                    <div className="fw-card-top">
                      <span className="fw-card-name" title={fw.name || fw.appId}>
                        {fw.name || fw.appId}
                      </span>
                      <div className="fw-card-badges">
                        {fw.channel && (
                          <span className={`fw-ch ${fw.channel}`}>
                            {fw.channel}
                          </span>
                        )}
                        <span className="fw-ver">{fw.version}</span>
                      </div>
                    </div>

                    {fw.summary && (
                      <p className="fw-card-desc" title={fw.summary}>
                        {fw.summary}
                      </p>
                    )}

                    <div className="fw-card-foot">
                      <div className="fw-card-meta">
                        <span className="fw-appid" title={fw.appId}>
                          {fw.appId}
                        </span>
                        {sizeKb && <span className="fw-size">{sizeKb}</span>}
                        {isCurrent && (
                          <span className="fw-cur-pill">
                            <CheckCircle2 style={{ width: 11, height: 11 }} />
                            当前运行
                          </span>
                        )}
                      </div>
                      <button
                        className={`btn xs ${isCurrent ? '' : 'primary'}`}
                        onClick={() => onFirmwarePlaceholderClick(fw)}
                      >
                        <Download className="ic" style={{ width: 12, height: 12 }} />
                        {isCurrent ? '重新烧录' : '在线烧录'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="fw-empty">暂无在线固件清单，可使用底部本地 .ufs2 刷入</div>
          )}
        </div>

        {/* 固定置底：刷机进度 + 本地 .ufs2 签名固件刷入 / 救砖 */}
        <div className="fw-footer">
          {session.flashProgress && (
            <div className="flash-progress" style={{ marginTop: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                <span>{session.flashProgress.message}</span>
                <span className="mono">{session.flashProgress.percent}%</span>
              </div>
              <div className="flash-bar">
                <i style={{ width: `${session.flashProgress.percent}%` }} />
              </div>
              {session.waitingBootPort && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <div className="guide-anchor" style={{ flex: 1, display: 'flex' }}>
                      <div className="guide-bubble top accent" role="status">
                        <span>设备已进入 Bootloader，请点击此处选择串口继续烧录</span>
                      </div>
                      <button className="btn sm primary" style={{ flex: 1 }} onClick={onConfirmBootPort}>
                        <RefreshCw className="ic" style={{ width: 13, height: 13 }} />
                        选择 Bootloader 串口
                      </button>
                    </div>
                    <button className="btn sm ghost" onClick={onCancelBootPort}>
                      取消
                    </button>
                  </div>
                  <div className="muted" style={{ fontSize: 11, lineHeight: 1.45 }}>
                    首次刷机需手动授权一次 Bootloader 串口；授权成功后，后续刷机将自动重连。
                  </div>
                </div>
              )}
            </div>
          )}

          <div
            className={`ufs2-drop compact${dragOver ? ' drag' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              handleFileSelected(e.dataTransfer.files?.[0]);
            }}
          >
            <div className="ufs2-row">
              <div className="ufs2-ic">
                <Upload style={{ width: 15, height: 15 }} />
              </div>
              <div className="ufs2-txt">
                <div className="ufs2-title">本地 .ufs2 刷入 / 救砖</div>
                <div className="ufs2-sub">
                  拖拽或选择签名包 · 上限 {Math.round(selectedBoard.bootLayout.maxAppBytes / 1024)} KiB
                </div>
              </div>
              <button
                className="btn xs"
                onClick={() => fileInputRef.current?.click()}
              >
                选择文件
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".ufs2"
                style={{ display: 'none' }}
                onChange={(e) => {
                  handleFileSelected(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
