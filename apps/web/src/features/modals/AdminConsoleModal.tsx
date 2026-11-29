import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Cpu,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  ShieldCheck,
  Star,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { BoardRegistry } from '@peekbit/protocol';
import { httpCloudProvider } from '@/services/cloud/httpProvider';
import type {
  AdminCommunityItemRecord,
  AdminFirmwareRecord,
  AdminUserRecord,
  FirmwareAppRecord,
} from '@/services/cloud/types';

type AdminTab = 'firmwares' | 'community' | 'users';

export function AdminConsoleModal({
  open,
  onClose,
  onChanged,
  onNotify,
}: {
  open: boolean;
  onClose: () => void;
  onChanged: () => void;
  onNotify: (msg: string) => void;
}) {
  const boards = BoardRegistry.getAll();
  const [tab, setTab] = useState<AdminTab>('firmwares');
  const [selectedBoardId, setSelectedBoardId] = useState<string>(
    () => boards[0]?.boardId ?? 'bar-279',
  );
  const [selectedFirmwareId, setSelectedFirmwareId] = useState<string>('');

  const [firmwareApps, setFirmwareApps] = useState<FirmwareAppRecord[]>([]);
  const [firmwares, setFirmwares] = useState<AdminFirmwareRecord[]>([]);
  const [communityItems, setCommunityItems] = useState<AdminCommunityItemRecord[]>([]);
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [loading, setLoading] = useState(false);

  // 新增固件形态表单
  const [showNewApp, setShowNewApp] = useState(false);
  const [newFwId, setNewFwId] = useState('');
  const [newAppId, setNewAppId] = useState('clock-agent-frames');
  const [newPanelId, setNewPanelId] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newAppSummary, setNewAppSummary] = useState('');

  // 上传 .ufs2 表单
  const [channel, setChannel] = useState<'stable' | 'beta'>('stable');
  const [version, setVersion] = useState('');
  const [fwSummary, setFwSummary] = useState('');
  const [releaseNotes, setReleaseNotes] = useState('');
  const [setLatest, setSetLatest] = useState(true);
  const [ufs2File, setUfs2File] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // 用户改密临时输入
  const [passwordDrafts, setPasswordDrafts] = useState<Record<number, string>>({});

  const refreshAll = async () => {
    setLoading(true);
    try {
      const [appsList, fwList, cmList, userList] = await Promise.all([
        httpCloudProvider.adminListFirmwareApps(),
        httpCloudProvider.adminListFirmwares(),
        httpCloudProvider.adminListCommunityItems(),
        httpCloudProvider.adminListUsers(),
      ]);
      setFirmwareApps(appsList);
      setFirmwares(fwList);
      setCommunityItems(cmList);
      setUsers(userList);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '加载管理数据失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    void refreshAll();
  }, [open]);

  const appsForBoard = useMemo(
    () => firmwareApps.filter((a) => a.boardId === selectedBoardId),
    [firmwareApps, selectedBoardId],
  );

  useEffect(() => {
    if (appsForBoard.length === 0) {
      setSelectedFirmwareId('');
      return;
    }
    if (!appsForBoard.some((a) => a.firmwareId === selectedFirmwareId)) {
      setSelectedFirmwareId(appsForBoard[0]!.firmwareId);
    }
  }, [appsForBoard, selectedFirmwareId]);

  const activeBoard = BoardRegistry.getById(selectedBoardId) ?? boards[0];
  const activeFirmwareApp = appsForBoard.find(
    (a) => a.firmwareId === selectedFirmwareId,
  );
  const versionsForApp = useMemo(
    () =>
      firmwares.filter(
        (f) => f.boardId === selectedBoardId && f.firmwareId === selectedFirmwareId,
      ),
    [firmwares, selectedBoardId, selectedFirmwareId],
  );

  if (!open) return null;

  const handleCreateApp = async () => {
    if (!newFwId.trim() || !newDisplayName.trim()) {
      onNotify('请填写 firmwareId 与固件显示名称');
      return;
    }
    try {
      await httpCloudProvider.adminCreateFirmwareApp({
        firmwareId: newFwId.trim(),
        boardId: selectedBoardId,
        appId: newAppId,
        panelId: (newPanelId || newFwId).trim(),
        displayName: newDisplayName.trim(),
        summary: newAppSummary.trim(),
      });
      onNotify(`已注册固件形态：${newFwId.trim()}`);
      setShowNewApp(false);
      setNewFwId('');
      setNewPanelId('');
      setNewDisplayName('');
      setNewAppSummary('');
      await refreshAll();
      onChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '新增固件形态失败');
    }
  };

  const handleUploadUfs2 = async () => {
    if (!selectedFirmwareId) {
      onNotify('请先选择目标固件形态');
      return;
    }
    if (!version.trim() || !ufs2File) {
      onNotify('请填写版本号并选择签名 .ufs2 文件');
      return;
    }
    try {
      await httpCloudProvider.adminUploadFirmware({
        firmwareId: selectedFirmwareId,
        channel,
        version: version.trim(),
        summary: fwSummary.trim(),
        releaseNotes: releaseNotes.trim(),
        setLatest,
        file: ufs2File,
      });
      onNotify(`固件 ${selectedFirmwareId} ${version.trim()} 发布成功`);
      setVersion('');
      setFwSummary('');
      setReleaseNotes('');
      setUfs2File(null);
      await refreshAll();
      onChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '固件发布失败');
    }
  };

  return (
    <div
      className="modal-wrap"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal lg" style={{ maxWidth: 940 }}>
        <div className="m-head">
          <div>
            <div className="eyebrow">PeekBit Cloud · Admin Console</div>
            <h3>云端管理后台</h3>
          </div>
          <div className="tabs" style={{ marginLeft: 18 }}>
            <button
              className={tab === 'firmwares' ? 'active' : ''}
              onClick={() => setTab('firmwares')}
            >
              <Cpu className="ic" style={{ width: 13, height: 13 }} />
              硬件与固件
            </button>
            <button
              className={tab === 'community' ? 'active' : ''}
              onClick={() => setTab('community')}
            >
              <ShieldCheck className="ic" style={{ width: 13, height: 13 }} />
              社区内容 ({communityItems.length})
            </button>
            <button
              className={tab === 'users' ? 'active' : ''}
              onClick={() => setTab('users')}
            >
              <Users className="ic" style={{ width: 13, height: 13 }} />
              用户列表 ({users.length})
            </button>
          </div>
          <button className="btn icon" style={{ marginLeft: 'auto' }} onClick={onClose}>
            <X className="ic" />
          </button>
        </div>

        <div className="m-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {loading && (
            <div className="muted" style={{ fontSize: 12 }}>
              正在同步云端数据…
            </div>
          )}

          {tab === 'firmwares' && (
            <>
              {/* 第一级：选择硬件板卡 */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span className="muted" style={{ fontSize: 12, fontWeight: 700 }}>
                  1. 硬件型号
                </span>
                <div className="seg">
                  {boards.map((b) => (
                    <button
                      key={b.boardId}
                      className={selectedBoardId === b.boardId ? 'active' : ''}
                      onClick={() => {
                        setSelectedBoardId(b.boardId);
                        setNewAppId(b.supportedApps[0] ?? 'clock-agent-proc');
                      }}
                    >
                      {b.displayName}
                    </button>
                  ))}
                </div>
                <span className="spacer" />
                <button
                  className="btn sm"
                  onClick={() => {
                    setNewAppId(activeBoard?.supportedApps[0] ?? 'clock-agent-proc');
                    setShowNewApp((v) => !v);
                  }}
                >
                  <Plus className="ic" style={{ width: 13, height: 13 }} />
                  新增固件形态
                </button>
              </div>

              {showNewApp && activeBoard && (
                <div
                  style={{
                    border: '1px solid var(--line)',
                    borderRadius: 12,
                    padding: 14,
                    background: 'var(--panel-2)',
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: 10,
                  }}
                >
                  <input
                    type="text"
                    placeholder="firmwareId（唯一标识）"
                    value={newFwId}
                    onChange={(e) => setNewFwId(e.target.value)}
                  />
                  <select
                    value={newAppId}
                    onChange={(e) => setNewAppId(e.target.value)}
                  >
                    {activeBoard.supportedApps.map((appId) => (
                      <option key={appId} value={appId}>
                        appId: {appId}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="panelId（默认同 firmwareId）"
                    value={newPanelId}
                    onChange={(e) => setNewPanelId(e.target.value)}
                  />
                  <input
                    type="text"
                    placeholder="显示名称（如 PeekBit 硬件监控固件）"
                    value={newDisplayName}
                    onChange={(e) => setNewDisplayName(e.target.value)}
                  />
                  <input
                    type="text"
                    placeholder="一句话功能说明"
                    value={newAppSummary}
                    onChange={(e) => setNewAppSummary(e.target.value)}
                  />
                  <button className="btn primary sm" onClick={() => void handleCreateApp()}>
                    确认注册形态
                  </button>
                </div>
              )}

              {/* 第二级：选择功能固件与对应控制面板 */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span className="muted" style={{ fontSize: 12, fontWeight: 700 }}>
                  2. 固件形态 / 面板
                </span>
                <div className="seg" style={{ flexWrap: 'wrap' }}>
                  {appsForBoard.length === 0 ? (
                    <span className="muted" style={{ fontSize: 12, padding: '4px 8px' }}>
                      当前硬件尚未注册固件形态，请先点击右侧「新增固件形态」
                    </span>
                  ) : (
                    appsForBoard.map((app) => (
                      <button
                        key={app.firmwareId}
                        className={selectedFirmwareId === app.firmwareId ? 'active' : ''}
                        onClick={() => setSelectedFirmwareId(app.firmwareId)}
                      >
                        {app.displayName} ({app.appId})
                      </button>
                    ))
                  )}
                </div>
              </div>

              {activeFirmwareApp && (
                <div
                  style={{
                    border: '1px solid var(--line)',
                    borderRadius: 12,
                    padding: 14,
                    background: 'var(--panel-2)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <span className="chip mono">board: {activeFirmwareApp.boardId}</span>
                    <span className="chip mono">app: {activeFirmwareApp.appId}</span>
                    <span className="chip mono">panel: {activeFirmwareApp.panelId}</span>
                  </div>

                  {/* 发布新 .ufs2 */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '110px 110px 1fr 1fr auto',
                      gap: 8,
                      alignItems: 'center',
                    }}
                  >
                    <select
                      value={channel}
                      onChange={(e) => setChannel(e.target.value as 'stable' | 'beta')}
                    >
                      <option value="stable">stable</option>
                      <option value="beta">beta</option>
                    </select>
                    <input
                      type="text"
                      placeholder="版本号 v2.4.1"
                      value={version}
                      onChange={(e) => setVersion(e.target.value)}
                    />
                    <input
                      type="text"
                      placeholder="更新摘要"
                      value={fwSummary}
                      onChange={(e) => setFwSummary(e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload className="ic" style={{ width: 13, height: 13 }} />
                      {ufs2File ? ufs2File.name : '选择签名 .ufs2'}
                    </button>
                    <button
                      type="button"
                      className="btn primary sm"
                      onClick={() => void handleUploadUfs2()}
                    >
                      发布版本
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".ufs2"
                      style={{ display: 'none' }}
                      onChange={(e) => setUfs2File(e.target.files?.[0] ?? null)}
                    />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <input
                      type="text"
                      style={{ flex: 1 }}
                      placeholder="详细 Release Notes（可选）"
                      value={releaseNotes}
                      onChange={(e) => setReleaseNotes(e.target.value)}
                    />
                    <label className="sw">
                      <input
                        type="checkbox"
                        checked={setLatest}
                        onChange={(e) => setSetLatest(e.target.checked)}
                      />
                      <span />
                      设为该通道最新版本
                    </label>
                  </div>
                </div>
              )}

              {/* 版本清单 */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {versionsForApp.length === 0 ? (
                  <div className="fw-empty">当前固件形态下暂无已上传的 .ufs2 版本</div>
                ) : (
                  versionsForApp.map((fw) => (
                    <div
                      key={fw.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '10px 12px',
                        borderRadius: 10,
                        border: '1px solid var(--line)',
                        background: 'var(--panel)',
                        opacity: fw.status === 'yanked' ? 0.55 : 1,
                      }}
                    >
                      <span className="mono" style={{ fontWeight: 700 }}>
                        {fw.version}
                      </span>
                      <span className="chip">{fw.channel}</span>
                      {fw.isLatest && (
                        <span className="chip" style={{ color: 'var(--accent)' }}>
                          最新
                        </span>
                      )}
                      {fw.status === 'yanked' && (
                        <span className="chip" style={{ color: 'var(--danger)' }}>
                          已下架
                        </span>
                      )}
                      <span className="muted mono" style={{ fontSize: 11.5 }}>
                        {(fw.imageLen / 1024).toFixed(1)} KiB · build {fw.buildVer}
                      </span>
                      <span className="muted" style={{ fontSize: 12, flex: 1 }}>
                        {fw.summary}
                      </span>
                      {!fw.isLatest && fw.status === 'published' && (
                        <button
                          className="btn xs"
                          onClick={async () => {
                            await httpCloudProvider.adminUpdateFirmware(fw.id, {
                              isLatest: true,
                            });
                            await refreshAll();
                            onChanged();
                          }}
                        >
                          设为最新
                        </button>
                      )}
                      <button
                        className="btn xs"
                        onClick={async () => {
                          await httpCloudProvider.adminUpdateFirmware(fw.id, {
                            status: fw.status === 'published' ? 'yanked' : 'published',
                          });
                          await refreshAll();
                          onChanged();
                        }}
                      >
                        {fw.status === 'published' ? '下架' : '恢复'}
                      </button>
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          {tab === 'community' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {communityItems.length === 0 ? (
                <div className="fw-empty">社区暂无作品</div>
              ) : (
                communityItems.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: '10px 12px',
                      borderRadius: 10,
                      border: '1px solid var(--line)',
                      background: 'var(--panel)',
                      opacity: item.status === 'hidden' ? 0.6 : 1,
                    }}
                  >
                    <span className="chip">{item.type}</span>
                    <span className="chip mono">{item.boardScope}</span>
                    <strong style={{ fontSize: 13 }}>{item.title}</strong>
                    <span className="muted" style={{ fontSize: 12 }}>
                      by {item.user} · ♥ {item.likesCount} · ↓ {item.downloadsCount}
                    </span>
                    <span className="spacer" />
                    <button
                      className={`btn xs${item.featured ? ' primary' : ''}`}
                      onClick={async () => {
                        await httpCloudProvider.adminUpdateCommunityItem(item.id, {
                          featured: !item.featured,
                        });
                        await refreshAll();
                        onChanged();
                      }}
                    >
                      <Star className="ic" style={{ width: 12, height: 12 }} />
                      {item.featured ? '已精选' : '精选'}
                    </button>
                    <button
                      className="btn xs"
                      onClick={async () => {
                        await httpCloudProvider.adminUpdateCommunityItem(item.id, {
                          status: item.status === 'published' ? 'hidden' : 'published',
                        });
                        await refreshAll();
                        onChanged();
                      }}
                    >
                      {item.status === 'published' ? (
                        <>
                          <EyeOff className="ic" style={{ width: 12, height: 12 }} />
                          隐藏
                        </>
                      ) : (
                        <>
                          <Eye className="ic" style={{ width: 12, height: 12 }} />
                          恢复显示
                        </>
                      )}
                    </button>
                    <button
                      className="btn xs"
                      style={{ color: 'var(--danger)' }}
                      onClick={async () => {
                        await httpCloudProvider.adminDeleteCommunityItem(item.id);
                        onNotify(`已删除作品「${item.title}」`);
                        await refreshAll();
                        onChanged();
                      }}
                    >
                      <Trash2 className="ic" style={{ width: 12, height: 12 }} />
                      删除
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'users' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {users.map((u) => (
                <div
                  key={u.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: '1px solid var(--line)',
                    background: 'var(--panel)',
                    opacity: u.isBanned ? 0.6 : 1,
                  }}
                >
                  <span className="mono muted">#{u.id}</span>
                  <strong>{u.username}</strong>
                  <span className="chip">{u.role}</span>
                  <span className="muted" style={{ fontSize: 12 }}>
                    作品 {u.itemsCount}
                  </span>
                  {u.isBanned && (
                    <span className="chip" style={{ color: 'var(--danger)' }}>
                      已封禁
                    </span>
                  )}
                  <span className="spacer" />
                  <input
                    type="password"
                    style={{ width: 150 }}
                    placeholder="输入新密码 (≥6位)"
                    value={passwordDrafts[u.id] ?? ''}
                    onChange={(e) =>
                      setPasswordDrafts((prev) => ({
                        ...prev,
                        [u.id]: e.target.value,
                      }))
                    }
                  />
                  <button
                    className="btn xs"
                    onClick={async () => {
                      const nextPw = passwordDrafts[u.id] ?? '';
                      if (nextPw.length < 6) {
                        onNotify('新密码至少需要 6 位');
                        return;
                      }
                      try {
                        await httpCloudProvider.adminUpdateUser(u.id, {
                          newPassword: nextPw,
                        });
                        setPasswordDrafts((prev) => ({ ...prev, [u.id]: '' }));
                        onNotify(`已重置用户 ${u.username} 的密码`);
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : '改密失败');
                      }
                    }}
                  >
                    <KeyRound className="ic" style={{ width: 12, height: 12 }} />
                    改密
                  </button>
                  {u.role !== 'admin' && (
                    <button
                      className="btn xs"
                      style={{ color: u.isBanned ? 'var(--ok)' : 'var(--danger)' }}
                      onClick={async () => {
                        await httpCloudProvider.adminUpdateUser(u.id, {
                          isBanned: !u.isBanned,
                        });
                        await refreshAll();
                      }}
                    >
                      {u.isBanned ? '解封' : '封禁'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
