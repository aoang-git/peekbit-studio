import { useRef, useState } from 'react';
import {
  ChevronLeft,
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

        <div className="scroll pad" style={{ paddingTop: 14 }}>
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

          {firmwares.length > 0 ? (
            <div className="fw-list">
              {firmwares.map((fw, idx) => {
                const isCurrent = idx === 0 && isConnected && !isBootloader;
                return (
                  <div key={fw.id} className={`fw-row${isCurrent ? ' current' : ''}`}>
                    <span className="n" title={`${fw.name} (${fw.appId})`}>
                      <span>{fw.name}</span>
                      <span className="chip" style={{ fontSize: 10.5, padding: '1px 6px' }}>
                        {fw.appId}
                      </span>
                      {fw.channel && (
                        <span className="chip" style={{ fontSize: 10.5, padding: '1px 6px' }}>
                          {fw.channel}
                        </span>
                      )}
                      {isCurrent && <span className="fw-cur">当前</span>}
                    </span>
                    <span className="v">{fw.version}</span>
                    <button
                      className={`btn sm ${isCurrent ? '' : 'primary'}`}
                      onClick={() => onFirmwarePlaceholderClick(fw)}
                    >
                      <Download className="ic" style={{ width: 14, height: 14 }} />
                      {isCurrent ? '重新烧录' : '在线烧录'}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="fw-empty">暂无在线固件清单，可使用下方本地 .ufs2 刷入</div>
          )}

          <div
            className={`ufs2-drop${dragOver ? ' drag' : ''}`}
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
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Upload className="ic" style={{ color: 'var(--accent)', width: 18, height: 18 }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>本地 .ufs2 签名固件刷入 / 救砖</div>
                <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>
                  拖拽 .ufs2 文件到此，或点击选择本地固件包（上限 {Math.round(selectedBoard.bootLayout.maxAppBytes / 1024)} KiB）
                </div>
              </div>
              <button
                className="btn sm"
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

          {session.flashProgress && (
            <div className="flash-progress">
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
                    <button className="btn sm primary" style={{ flex: 1 }} onClick={onConfirmBootPort}>
                      <RefreshCw className="ic" style={{ width: 13, height: 13 }} />
                      选择 Bootloader 串口
                    </button>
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
        </div>
      </div>
    </section>
  );
}
