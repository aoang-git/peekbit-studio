import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Check,
  Cpu,
  ExternalLink,
  Eye,
  EyeOff,
  FileArchive,
  ImagePlus,
  KeyRound,
  Link2,
  Pencil,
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
  DownloadFileRecord,
  DownloadLinkRecord,
  FirmwareAppRecord,
} from '@/services/cloud/types';

export type AdminTab = 'firmwares' | 'downloads' | 'community' | 'users';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function extractExtLabel(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  if (idx <= 0 || idx === fileName.length - 1) return 'FILE';
  return fileName.slice(idx + 1).toUpperCase().slice(0, 6);
}

function resolveDownloadLinks(item: DownloadFileRecord): DownloadLinkRecord[] {
  if (item.links && item.links.length > 0) return item.links;
  const fallback: DownloadLinkRecord[] = [];
  if (item.websiteUrl?.trim()) fallback.push({ label: '官网', url: item.websiteUrl.trim() });
  if (item.githubUrl?.trim()) fallback.push({ label: 'GitHub', url: item.githubUrl.trim() });
  return fallback;
}

function LocalImageTile({
  file,
  isCover,
  canSetCover,
  onSetCover,
  onRemove,
}: {
  file: File;
  isCover: boolean;
  canSetCover: boolean;
  onSetCover: () => void;
  onRemove: () => void;
}) {
  const [previewUrl, setPreviewUrl] = useState<string>('');

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return (
    <div className={`dl-img-tile${isCover ? ' is-cover' : ''}`} title={file.name}>
      {previewUrl && <img src={previewUrl} alt={file.name} />}
      {isCover ? (
        <span className="dl-img-cover-tag">头图</span>
      ) : canSetCover ? (
        <button
          type="button"
          className="dl-img-set-cover"
          onClick={onSetCover}
          title="设为头图"
        >
          设为头图
        </button>
      ) : null}
      <button
        type="button"
        className="dl-img-remove"
        onClick={onRemove}
        title="移除图片"
      >
        <X style={{ width: 11, height: 11 }} />
      </button>
    </div>
  );
}

export function AdminConsoleModal({
  open,
  initialTab,
  onClose,
  onChanged,
  onNotify,
}: {
  open: boolean;
  initialTab?: AdminTab;
  onClose: () => void;
  onChanged: () => void;
  onNotify: (msg: string) => void;
}) {
  const boards = BoardRegistry.getAll();
  const [tab, setTab] = useState<AdminTab>(initialTab ?? 'firmwares');
  const [selectedBoardId, setSelectedBoardId] = useState<string>(
    () => boards[0]?.boardId ?? 'bar-279',
  );
  const [selectedFirmwareId, setSelectedFirmwareId] = useState<string>('');

  const [firmwareApps, setFirmwareApps] = useState<FirmwareAppRecord[]>([]);
  const [firmwares, setFirmwares] = useState<AdminFirmwareRecord[]>([]);
  const [downloadFiles, setDownloadFiles] = useState<DownloadFileRecord[]>([]);
  const [communityItems, setCommunityItems] = useState<AdminCommunityItemRecord[]>([]);
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [loading, setLoading] = useState(false);

  // 资源下载上传与编辑表单
  const [dlFile, setDlFile] = useState<File | null>(null);
  const [dlFileName, setDlFileName] = useState('');
  const [dlDescription, setDlDescription] = useState('');
  const [dlLinks, setDlLinks] = useState<DownloadLinkRecord[]>([]);
  const [dlImages, setDlImages] = useState<File[]>([]);
  const [dlUploading, setDlUploading] = useState(false);
  const dlFileInputRef = useRef<HTMLInputElement | null>(null);
  const dlImagesInputRef = useRef<HTMLInputElement | null>(null);
  const [editingDlId, setEditingDlId] = useState<number | null>(null);
  const [editDlName, setEditDlName] = useState('');
  const [editDlDesc, setEditDlDesc] = useState('');
  const [editDlLinks, setEditDlLinks] = useState<DownloadLinkRecord[]>([]);
  const [editKeepImageSha256s, setEditKeepImageSha256s] = useState<string[]>([]);
  const [editNewImages, setEditNewImages] = useState<File[]>([]);
  const [editDlFile, setEditDlFile] = useState<File | null>(null);
  const [editDlSaving, setEditDlSaving] = useState(false);
  const editDlFileInputRef = useRef<HTMLInputElement | null>(null);
  const editDlImagesInputRef = useRef<HTMLInputElement | null>(null);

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
      const [appsList, fwList, dlList, cmList, userList] = await Promise.all([
        httpCloudProvider.adminListFirmwareApps(),
        httpCloudProvider.adminListFirmwares(),
        httpCloudProvider.adminListDownloads().catch(() => [] as DownloadFileRecord[]),
        httpCloudProvider.adminListCommunityItems(),
        httpCloudProvider.adminListUsers(),
      ]);
      setFirmwareApps(appsList);
      setFirmwares(fwList);
      setDownloadFiles(dlList);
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
    if (initialTab) setTab(initialTab);
    void refreshAll();
  }, [open, initialTab]);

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

  const validateDraftLinks = (links: DownloadLinkRecord[]): DownloadLinkRecord[] | null => {
    const cleaned: DownloadLinkRecord[] = [];
    for (const row of links) {
      const label = row.label.trim();
      const url = row.url.trim();
      if (!label && !url) continue;
      if (!label || !url) {
        onNotify('请同时填写链接名称与链接地址');
        return null;
      }
      if (!/^https?:\/\//i.test(url)) {
        onNotify(`链接「${label}」需要以 http:// 或 https:// 开头`);
        return null;
      }
      cleaned.push({ label, url });
    }
    return cleaned;
  };

  const handleUploadDownloadFile = async () => {
    if (!dlFile) {
      onNotify('请先选择要上传的文件');
      return;
    }
    const cleanedLinks = validateDraftLinks(dlLinks);
    if (!cleanedLinks) return;
    setDlUploading(true);
    try {
      const created = await httpCloudProvider.adminUploadDownload({
        file: dlFile,
        fileName: dlFileName.trim() || dlFile.name,
        description: dlDescription.trim(),
        links: cleanedLinks,
        images: dlImages.length > 0 ? dlImages : undefined,
      });
      onNotify(`已上传资源文件：${created.fileName}`);
      setDlFile(null);
      setDlFileName('');
      setDlDescription('');
      setDlLinks([]);
      setDlImages([]);
      await refreshAll();
      onChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '资源文件上传失败');
    } finally {
      setDlUploading(false);
    }
  };

  const handleSaveEditDownload = async (id: number) => {
    if (!editDlName.trim()) {
      onNotify('文件名不能为空');
      return;
    }
    const cleanedLinks = validateDraftLinks(editDlLinks);
    if (!cleanedLinks) return;
    setEditDlSaving(true);
    try {
      await httpCloudProvider.adminUpdateDownload(id, {
        file: editDlFile ?? undefined,
        fileName: editDlName.trim(),
        description: editDlDesc.trim(),
        links: cleanedLinks,
        keepImageSha256s: editKeepImageSha256s,
        images: editNewImages.length > 0 ? editNewImages : undefined,
      });
      onNotify('资源文件已更新');
      setEditingDlId(null);
      setEditDlFile(null);
      setEditNewImages([]);
      await refreshAll();
      onChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '更新资源文件失败');
    } finally {
      setEditDlSaving(false);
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
              className={tab === 'downloads' ? 'active' : ''}
              onClick={() => setTab('downloads')}
            >
              <Box className="ic" style={{ width: 13, height: 13 }} />
              资源文件 ({downloadFiles.length})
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
                        {formatBytes(fw.imageLen)} · build {fw.buildVer}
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

          {tab === 'downloads' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* 上传新资源文件卡片 */}
              <div className="dl-form-card">
                <div className="dl-form-head">
                  <div className="dl-form-title">
                    <Upload style={{ width: 15, height: 15, color: 'var(--accent)' }} />
                    上传资源下载文件
                  </div>
                  <span className="muted" style={{ fontSize: 11.5 }}>
                    支持任意文件格式 · 单文件上限 50 MB
                  </span>
                </div>

                {/* 1. 选择文件 */}
                <button
                  type="button"
                  className={`dl-file-drop${dlFile ? ' has-file' : ''}`}
                  onClick={() => dlFileInputRef.current?.click()}
                >
                  <div className="dl-file-drop-ic">
                    <FileArchive style={{ width: 17, height: 17 }} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: 13,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {dlFile ? dlFile.name : '点击选择本地文件'}
                    </div>
                    <div className="muted" style={{ fontSize: 11.5, marginTop: 1 }}>
                      {dlFile
                        ? `${formatBytes(dlFile.size)} · 点击可重新选择`
                        : '如：上位机安装包、3D 外壳 .stl、说明文档等'}
                    </div>
                  </div>
                  <span className="btn xs" style={{ pointerEvents: 'none' }}>
                    {dlFile ? '更换文件' : '浏览文件'}
                  </span>
                </button>
                <input
                  ref={dlFileInputRef}
                  type="file"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const picked = e.target.files?.[0] ?? null;
                    setDlFile(picked);
                    if (picked) setDlFileName(picked.name);
                    e.target.value = '';
                  }}
                />

                {/* 2. 文件名与说明 */}
                <div className="dl-field-grid">
                  <div className="dl-field">
                    <label className="dl-field-label">
                      <span>显示文件名</span>
                      <span className="dl-field-hint">含后缀</span>
                    </label>
                    <input
                      type="text"
                      className="input"
                      placeholder="例如：PeekBit外壳.stl"
                      value={dlFileName}
                      onChange={(e) => setDlFileName(e.target.value)}
                    />
                  </div>
                  <div className="dl-field">
                    <label className="dl-field-label">
                      <span>文件说明</span>
                      <span className="dl-field-hint">可选</span>
                    </label>
                    <input
                      type="text"
                      className="input"
                      placeholder="例如：适用于 3D 打印加工的外壳模型"
                      value={dlDescription}
                      onChange={(e) => setDlDescription(e.target.value)}
                    />
                  </div>
                </div>

                {/* 3. 自定义跳转链接 */}
                <div className="dl-field">
                  <div className="dl-field-label">
                    <span>跳转链接（可选）</span>
                    <button
                      type="button"
                      className="btn xs ghost"
                      disabled={dlLinks.length >= 8}
                      onClick={() =>
                        setDlLinks((prev) => [...prev, { label: '', url: '' }])
                      }
                    >
                      <Plus style={{ width: 12, height: 12 }} />
                      添加链接 ({dlLinks.length}/8)
                    </button>
                  </div>
                  {dlLinks.length === 0 ? (
                    <div className="muted" style={{ fontSize: 11.5 }}>
                      可自由添加官网、GitHub、文档、购买页等任意名称的跳转链接。
                    </div>
                  ) : (
                    <div className="dl-links-list">
                      {dlLinks.map((lnk, idx) => (
                        <div key={idx} className="dl-link-row">
                          <input
                            type="text"
                            className="input"
                            placeholder="链接名称（如：官网）"
                            value={lnk.label}
                            onChange={(e) =>
                              setDlLinks((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, label: e.target.value } : r,
                                ),
                              )
                            }
                          />
                          <input
                            type="url"
                            className="input"
                            placeholder="https://..."
                            value={lnk.url}
                            onChange={(e) =>
                              setDlLinks((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, url: e.target.value } : r,
                                ),
                              )
                            }
                          />
                          <button
                            type="button"
                            className="btn xs ghost"
                            style={{ padding: 0, width: 30, color: 'var(--muted)' }}
                            title="删除此链接"
                            onClick={() =>
                              setDlLinks((prev) => prev.filter((_, i) => i !== idx))
                            }
                          >
                            <Trash2 style={{ width: 13, height: 13 }} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 4. 配图（第一张作为头图） */}
                <div className="dl-field">
                  <div className="dl-field-label">
                    <span>配图 · 实物图 / 二维码（可选，{dlImages.length}/6）</span>
                    <span className="dl-field-hint">第一张将作为左侧头图替换格式图标</span>
                  </div>
                  <div className="dl-img-grid">
                    {dlImages.map((img, idx) => (
                      <LocalImageTile
                        key={`${img.name}-${img.lastModified}-${idx}`}
                        file={img}
                        isCover={idx === 0}
                        canSetCover={idx > 0}
                        onSetCover={() =>
                          setDlImages((prev) => [
                            prev[idx]!,
                            ...prev.filter((_, i) => i !== idx),
                          ])
                        }
                        onRemove={() =>
                          setDlImages((prev) => prev.filter((_, i) => i !== idx))
                        }
                      />
                    ))}
                    {dlImages.length < 6 && (
                      <button
                        type="button"
                        className="dl-img-add"
                        onClick={() => dlImagesInputRef.current?.click()}
                      >
                        <ImagePlus style={{ width: 18, height: 18 }} />
                        <span>添加图片</span>
                      </button>
                    )}
                    <input
                      ref={dlImagesInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      multiple
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        const picked = Array.from(e.target.files ?? []);
                        if (picked.length > 0) {
                          setDlImages((prev) => [...prev, ...picked].slice(0, 6));
                        }
                        e.target.value = '';
                      }}
                    />
                  </div>
                </div>

                <div className="dl-form-foot">
                  <button
                    type="button"
                    className="btn sm primary"
                    disabled={!dlFile || dlUploading}
                    onClick={() => void handleUploadDownloadFile()}
                  >
                    <Upload className="ic" style={{ width: 13, height: 13 }} />
                    {dlUploading ? '上传中…' : '上传资源文件'}
                  </button>
                </div>
              </div>

              {/* 已上传资源列表 */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {downloadFiles.length === 0 ? (
                  <div className="muted" style={{ fontSize: 12.5, padding: 12, textAlign: 'center' }}>
                    暂无已上传的资源文件。
                  </div>
                ) : (
                  downloadFiles.map((item) => {
                    const isEditing = editingDlId === item.id;
                    const itemLinks = resolveDownloadLinks(item);
                    const coverImg = item.images?.[0];
                    const keptImageObjs = editKeepImageSha256s
                      .map((sha) => (item.images ?? []).find((img) => img.sha256 === sha))
                      .filter((x): x is NonNullable<typeof x> => Boolean(x));
                    const totalEditImages = keptImageObjs.length + editNewImages.length;

                    if (isEditing) {
                      return (
                        <div key={item.id} className="dl-form-card editing">
                          <div className="dl-form-head">
                            <div className="dl-form-title">
                              <Pencil style={{ width: 14, height: 14, color: 'var(--accent)' }} />
                              编辑资源文件
                            </div>
                            <span className="muted mono" style={{ fontSize: 11 }}>
                              ID #{item.id} · 当前 {formatBytes(item.fileSize)}
                            </span>
                          </div>

                          {/* 替换文件实体 */}
                          <button
                            type="button"
                            className={`dl-file-drop${editDlFile ? ' has-file' : ''}`}
                            onClick={() => editDlFileInputRef.current?.click()}
                          >
                            <div className="dl-file-drop-ic">
                              <FileArchive style={{ width: 16, height: 16 }} />
                            </div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div
                                style={{
                                  fontWeight: 700,
                                  fontSize: 12.5,
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {editDlFile
                                  ? `将替换为：${editDlFile.name}`
                                  : `当前文件：${item.fileName}`}
                              </div>
                              <div className="muted" style={{ fontSize: 11 }}>
                                {editDlFile
                                  ? `${formatBytes(editDlFile.size)} · 保存后生效`
                                  : '可选：点击选择新文件以替换原文件（不选则保留当前文件）'}
                              </div>
                            </div>
                            <span className="btn xs" style={{ pointerEvents: 'none' }}>
                              替换文件
                            </span>
                          </button>
                          <input
                            ref={editDlFileInputRef}
                            type="file"
                            style={{ display: 'none' }}
                            onChange={(e) => {
                              const picked = e.target.files?.[0] ?? null;
                              setEditDlFile(picked);
                              if (picked) setEditDlName(picked.name);
                              e.target.value = '';
                            }}
                          />

                          {/* 文件名与说明 */}
                          <div className="dl-field-grid">
                            <div className="dl-field">
                              <label className="dl-field-label">
                                <span>显示文件名</span>
                                <span className="dl-field-hint">含后缀</span>
                              </label>
                              <input
                                type="text"
                                className="input"
                                placeholder="文件名（含后缀）"
                                value={editDlName}
                                onChange={(e) => setEditDlName(e.target.value)}
                              />
                            </div>
                            <div className="dl-field">
                              <label className="dl-field-label">
                                <span>文件说明</span>
                                <span className="dl-field-hint">可选</span>
                              </label>
                              <input
                                type="text"
                                className="input"
                                placeholder="文件说明"
                                value={editDlDesc}
                                onChange={(e) => setEditDlDesc(e.target.value)}
                              />
                            </div>
                          </div>

                          {/* 自定义跳转链接 */}
                          <div className="dl-field">
                            <div className="dl-field-label">
                              <span>跳转链接（可选）</span>
                              <button
                                type="button"
                                className="btn xs ghost"
                                disabled={editDlLinks.length >= 8}
                                onClick={() =>
                                  setEditDlLinks((prev) => [...prev, { label: '', url: '' }])
                                }
                              >
                                <Plus style={{ width: 12, height: 12 }} />
                                添加链接 ({editDlLinks.length}/8)
                              </button>
                            </div>
                            {editDlLinks.length === 0 ? (
                              <div className="muted" style={{ fontSize: 11.5 }}>
                                暂无跳转链接，点击右上角可添加自定义名称的外部链接。
                              </div>
                            ) : (
                              <div className="dl-links-list">
                                {editDlLinks.map((lnk, idx) => (
                                  <div key={idx} className="dl-link-row">
                                    <input
                                      type="text"
                                      className="input"
                                      placeholder="链接名称（如：官网）"
                                      value={lnk.label}
                                      onChange={(e) =>
                                        setEditDlLinks((prev) =>
                                          prev.map((r, i) =>
                                            i === idx ? { ...r, label: e.target.value } : r,
                                          ),
                                        )
                                      }
                                    />
                                    <input
                                      type="url"
                                      className="input"
                                      placeholder="https://..."
                                      value={lnk.url}
                                      onChange={(e) =>
                                        setEditDlLinks((prev) =>
                                          prev.map((r, i) =>
                                            i === idx ? { ...r, url: e.target.value } : r,
                                          ),
                                        )
                                      }
                                    />
                                    <button
                                      type="button"
                                      className="btn xs ghost"
                                      style={{ padding: 0, width: 30, color: 'var(--muted)' }}
                                      title="删除此链接"
                                      onClick={() =>
                                        setEditDlLinks((prev) =>
                                          prev.filter((_, i) => i !== idx),
                                        )
                                      }
                                    >
                                      <Trash2 style={{ width: 13, height: 13 }} />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* 配图管理 */}
                          <div className="dl-field">
                            <div className="dl-field-label">
                              <span>配图（{totalEditImages}/6）</span>
                              <span className="dl-field-hint">第一张将作为左侧头图显示</span>
                            </div>
                            <div className="dl-img-grid">
                              {keptImageObjs.map((img, idx) => (
                                <div
                                  key={img.sha256}
                                  className={`dl-img-tile${idx === 0 ? ' is-cover' : ''}`}
                                >
                                  <img
                                    src={httpCloudProvider.getDownloadImageUrl(img)}
                                    alt="已上传图片"
                                  />
                                  {idx === 0 ? (
                                    <span className="dl-img-cover-tag">头图</span>
                                  ) : (
                                    <button
                                      type="button"
                                      className="dl-img-set-cover"
                                      onClick={() =>
                                        setEditKeepImageSha256s((prev) => [
                                          img.sha256,
                                          ...prev.filter((s) => s !== img.sha256),
                                        ])
                                      }
                                      title="设为头图"
                                    >
                                      设为头图
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="dl-img-remove"
                                    title="移除该图片"
                                    onClick={() =>
                                      setEditKeepImageSha256s((prev) =>
                                        prev.filter((s) => s !== img.sha256),
                                      )
                                    }
                                  >
                                    <X style={{ width: 11, height: 11 }} />
                                  </button>
                                </div>
                              ))}
                              {editNewImages.map((img, idx) => {
                                const isFirstOverall = keptImageObjs.length === 0 && idx === 0;
                                return (
                                  <LocalImageTile
                                    key={`${img.name}-${img.lastModified}-${idx}`}
                                    file={img}
                                    isCover={isFirstOverall}
                                    canSetCover={keptImageObjs.length === 0 && idx > 0}
                                    onSetCover={() =>
                                      setEditNewImages((prev) => [
                                        prev[idx]!,
                                        ...prev.filter((_, i) => i !== idx),
                                      ])
                                    }
                                    onRemove={() =>
                                      setEditNewImages((prev) =>
                                        prev.filter((_, i) => i !== idx),
                                      )
                                    }
                                  />
                                );
                              })}
                              {totalEditImages < 6 && (
                                <button
                                  type="button"
                                  className="dl-img-add"
                                  onClick={() => editDlImagesInputRef.current?.click()}
                                >
                                  <ImagePlus style={{ width: 18, height: 18 }} />
                                  <span>添加图片</span>
                                </button>
                              )}
                              <input
                                ref={editDlImagesInputRef}
                                type="file"
                                accept="image/png,image/jpeg,image/webp,image/gif"
                                multiple
                                style={{ display: 'none' }}
                                onChange={(e) => {
                                  const picked = Array.from(e.target.files ?? []);
                                  const remain = Math.max(0, 6 - editKeepImageSha256s.length);
                                  if (picked.length > 0 && remain > 0) {
                                    setEditNewImages((prev) =>
                                      [...prev, ...picked].slice(0, remain),
                                    );
                                  }
                                  e.target.value = '';
                                }}
                              />
                            </div>
                          </div>

                          <div className="dl-form-foot">
                            <button
                              type="button"
                              className="btn sm ghost"
                              onClick={() => {
                                setEditingDlId(null);
                                setEditDlFile(null);
                                setEditNewImages([]);
                              }}
                            >
                              取消
                            </button>
                            <button
                              type="button"
                              className="btn sm primary"
                              disabled={editDlSaving}
                              onClick={() => void handleSaveEditDownload(item.id)}
                            >
                              <Check style={{ width: 13, height: 13 }} />
                              {editDlSaving ? '保存中…' : '保存修改'}
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div key={item.id} className="dl-admin-item">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          {coverImg ? (
                            <div
                              style={{
                                position: 'relative',
                                width: 46,
                                height: 46,
                                borderRadius: 9,
                                overflow: 'hidden',
                                border: '1px solid var(--line-2)',
                                background: 'var(--panel)',
                                flex: 'none',
                              }}
                            >
                              <img
                                src={httpCloudProvider.getDownloadImageUrl(coverImg)}
                                alt={item.fileName}
                                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                              />
                              {(item.images?.length ?? 0) > 1 && (
                                <span className="dl-cover-count">+{item.images!.length - 1}</span>
                              )}
                            </div>
                          ) : (
                            <div
                              className="mono"
                              style={{
                                width: 46,
                                height: 46,
                                borderRadius: 9,
                                background: 'var(--accent-soft)',
                                color: 'var(--accent)',
                                border:
                                  '1px solid color-mix(in srgb, var(--accent) 32%, transparent)',
                                display: 'grid',
                                placeItems: 'center',
                                fontSize: 10.5,
                                fontWeight: 700,
                                flex: 'none',
                              }}
                            >
                              {extractExtLabel(item.fileName)}
                            </div>
                          )}

                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                                fontWeight: 700,
                                fontSize: 13,
                                flexWrap: 'wrap',
                              }}
                            >
                              <span className="mono">{item.fileName}</span>
                              <span className="muted mono" style={{ fontSize: 11, fontWeight: 500 }}>
                                {formatBytes(item.fileSize)} · 下载 {item.downloadsCount} 次
                              </span>
                            </div>
                            {item.description && (
                              <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                                {item.description}
                              </div>
                            )}
                            {(itemLinks.length > 0 || (item.images?.length ?? 0) > 0) && (
                              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 5 }}>
                                {itemLinks.map((lnk, idx) => (
                                  <a
                                    key={`${lnk.label}-${idx}`}
                                    href={lnk.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="dl-link-pill"
                                  >
                                    <Link2 style={{ width: 11, height: 11 }} />
                                    {lnk.label}
                                    <ExternalLink style={{ width: 10, height: 10, opacity: 0.65 }} />
                                  </a>
                                ))}
                                {(item.images?.length ?? 0) > 0 && (
                                  <span className="chip" style={{ fontSize: 10.5 }}>
                                    {item.images!.length} 张配图
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            className="btn xs"
                            onClick={() => {
                              setEditingDlId(item.id);
                              setEditDlName(item.fileName);
                              setEditDlDesc(item.description);
                              setEditDlLinks(resolveDownloadLinks(item));
                              setEditKeepImageSha256s((item.images ?? []).map((img) => img.sha256));
                              setEditNewImages([]);
                              setEditDlFile(null);
                            }}
                          >
                            <Pencil style={{ width: 12, height: 12 }} />
                            编辑
                          </button>
                          <button
                            type="button"
                            className="btn xs ghost"
                            style={{ color: 'var(--danger)' }}
                            onClick={async () => {
                              await httpCloudProvider.adminDeleteDownload(item.id);
                              onNotify(`已删除资源文件：${item.fileName}`);
                              await refreshAll();
                              onChanged();
                            }}
                          >
                            <Trash2 style={{ width: 12, height: 12 }} />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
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
                    <span className="chip">
                      {item.type === 'theme'
                        ? '主题'
                        : item.type === 'font'
                          ? '字体'
                          : item.type === 'gif'
                            ? '动图'
                            : '完整包'}
                    </span>
                    <span className="chip">
                      {item.boardScope === 'both'
                        ? '通用'
                        : (BoardRegistry.getById(item.boardScope)?.displayName ?? item.boardScope)}
                    </span>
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
                  <span className="chip">{u.role === 'admin' ? '管理员' : '普通用户'}</span>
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
