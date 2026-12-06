import { mockCloudProvider } from './mockProvider';
import type {
  AdminCommunityItemRecord,
  AdminFirmwareRecord,
  AdminUserRecord,
  CloudUser,
  CommunityHardwareTag,
  CommunityItemType,
  CommunityPlaceholderItem,
  DownloadFileRecord,
  FirmwareAppRecord,
  FirmwareCatalogItem,
  ICloudProvider,
} from './types';

const DEFAULT_API_BASE = 'https://api.peekbit.aoangen.top';
const TOKEN_STORAGE_KEY = 'peekbit-cloud-token';

export function getCloudApiBase(): string {
  const metaEnv = (
    import.meta as unknown as { env?: Record<string, string | undefined> }
  ).env;
  const configured = metaEnv?.VITE_API_BASE;
  return (configured && configured.trim()) || DEFAULT_API_BASE;
}

export function getStoredAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredAuthToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // 忽略存储限制
  }
}

function usernameHue(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) % 360;
  }
  return Math.abs(hash);
}

function formatFwHint(appScope: string): string {
  if (!appScope || appScope === 'all') return '全固件通用';
  return appScope;
}

interface BackendCommunityItem {
  id: number;
  type: CommunityItemType;
  title: string;
  desc: string;
  authorId: number;
  user: string;
  boardScope: CommunityHardwareTag;
  appScope: string;
  meta: Record<string, unknown>;
  payloadSha256: string;
  payloadSize: number;
  payloadUrl: string;
  directPayloadPath: string;
  likesCount: number;
  downloadsCount: number;
  featured: boolean;
  likedByMe?: boolean;
  createdAt: number;
}

function mapCommunityItem(raw: BackendCommunityItem): CommunityPlaceholderItem {
  const meta = raw.meta ?? {};
  const metaCfg =
    typeof meta.cfg === 'object' && meta.cfg !== null
      ? (meta.cfg as Record<string, unknown>)
      : undefined;
  const includes = Array.isArray(meta.includes)
    ? (meta.includes as unknown[]).map((v) => String(v))
    : raw.type === 'font'
      ? ['SFNT v2 · 5.6 KB']
      : raw.type === 'gif'
        ? [`SGPK v3 · ${(raw.payloadSize / 1024).toFixed(1)} KB`]
        : ['纯语义配置'];

  return {
    id: raw.id,
    type: raw.type,
    title: raw.title,
    user: raw.user,
    authorId: raw.authorId,
    hue: usernameHue(raw.user),
    hw: raw.boardScope,
    appScope: raw.appScope,
    fwHint: formatFwHint(raw.appScope),
    likes: raw.likesCount,
    downloads: raw.downloadsCount,
    featured: raw.featured,
    hot: raw.likesCount >= 10,
    likedByMe: raw.likedByMe,
    desc: raw.desc,
    includes,
    payloadUrl: raw.payloadUrl,
    directPayloadPath: raw.directPayloadPath,
    payloadSize: raw.payloadSize,
    createdAt: raw.createdAt,
    cfg: metaCfg
      ? {
          cardEnabled:
            typeof metaCfg.cardEnabled === 'boolean'
              ? metaCfg.cardEnabled
              : undefined,
          tb:
            typeof metaCfg.cardBgHex === 'string'
              ? metaCfg.cardBgHex
              : typeof metaCfg.tb === 'string'
                ? metaCfg.tb
                : undefined,
          fa:
            typeof metaCfg.defaultColorHex === 'string'
              ? metaCfg.defaultColorHex
              : typeof metaCfg.fa === 'string'
                ? metaCfg.fa
                : undefined,
          mode:
            metaCfg.mode === 'home' ||
            metaCfg.mode === 'face' ||
            metaCfg.mode === 'agent'
              ? metaCfg.mode
              : undefined,
          time: typeof metaCfg.time === 'string' ? metaCfg.time : undefined,
        }
      : undefined,
    gifBadge:
      typeof meta.slotCount === 'number'
        ? `${meta.slotCount} 槽 · ${meta.totalFrames ?? '?'} 帧`
        : undefined,
    fontFamily:
      typeof meta.fontName === 'string' ? meta.fontName : undefined,
  };
}

async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const base = getCloudApiBase().replace(/\/+$/, '');
  const token = getStoredAuthToken();
  const headers = new Headers(init.headers);
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers,
  });
  if (!res.ok) {
    let message = `请求失败 (${res.status})`;
    try {
      const errBody = (await res.json()) as { message?: string };
      if (errBody.message) message = errBody.message;
    } catch {
      // 忽略非 JSON 错误体
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export class HttpCloudProvider implements ICloudProvider {
  async listFirmwares(boardId: string): Promise<FirmwareCatalogItem[]> {
    try {
      const data = await apiFetch<{ items: FirmwareCatalogItem[] }>(
        `/v1/firmwares?boardId=${encodeURIComponent(boardId)}`,
      );
      return data.items;
    } catch {
      return mockCloudProvider.listFirmwares(boardId);
    }
  }

  async listCommunityItems(): Promise<CommunityPlaceholderItem[]> {
    const data = await apiFetch<{ items: BackendCommunityItem[] }>(
      '/v1/community/items?limit=100',
    );
    return data.items.map(mapCommunityItem);
  }

  async downloadFirmwareBytes(fw: FirmwareCatalogItem): Promise<Uint8Array> {
    const base = getCloudApiBase().replace(/\/+$/, '');
    const path = fw.directDownloadPath || fw.downloadUrl;
    if (!path) {
      throw new Error('该固件暂无在线下载地址，请使用本地 .ufs2 文件');
    }
    const url = path.startsWith('http') ? path : `${base}${path}`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`固件下载失败 (${res.status})`);
    }
    return new Uint8Array(await res.arrayBuffer());
  }

  async fetchCommunityPayloadText(item: CommunityPlaceholderItem): Promise<string> {
    const base = getCloudApiBase().replace(/\/+$/, '');
    const path = item.directPayloadPath || item.payloadUrl;
    if (!path) throw new Error('资源下载地址缺失');
    const url = path.startsWith('http') ? path : `${base}${path}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`拉取资源失败 (${res.status})`);
    return res.text();
  }

  async fetchCommunityPayloadBytes(item: CommunityPlaceholderItem): Promise<Uint8Array> {
    const base = getCloudApiBase().replace(/\/+$/, '');
    const path = item.directPayloadPath || item.payloadUrl;
    if (!path) throw new Error('资源下载地址缺失');
    const url = path.startsWith('http') ? path : `${base}${path}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`拉取资源失败 (${res.status})`);
    return new Uint8Array(await res.arrayBuffer());
  }

  // ---------- 用户认证 ----------

  async register(username: string, password: string): Promise<CloudUser> {
    const data = await apiFetch<{ token: string; user: CloudUser }>(
      '/v1/auth/register',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      },
    );
    setStoredAuthToken(data.token);
    return data.user;
  }

  async login(username: string, password: string): Promise<CloudUser> {
    const data = await apiFetch<{ token: string; user: CloudUser }>(
      '/v1/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      },
    );
    setStoredAuthToken(data.token);
    return data.user;
  }

  async getCurrentUser(): Promise<CloudUser | null> {
    if (!getStoredAuthToken()) return null;
    try {
      const data = await apiFetch<{ user: CloudUser }>('/v1/auth/me');
      return data.user;
    } catch {
      setStoredAuthToken(null);
      return null;
    }
  }

  logout(): void {
    setStoredAuthToken(null);
  }

  // ---------- 社区读写与统计 ----------

  async publishCommunityJson(input: {
    type: 'theme' | 'pack';
    title: string;
    desc: string;
    boardScope: CommunityHardwareTag;
    appScope: string;
    payload: unknown;
    meta?: Record<string, unknown>;
  }): Promise<CommunityPlaceholderItem> {
    const data = await apiFetch<{ item: BackendCommunityItem }>(
      '/v1/community/items',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      },
    );
    return mapCommunityItem(data.item);
  }

  async publishCommunityBinary(input: {
    type: 'font' | 'gif';
    title: string;
    desc: string;
    boardScope: CommunityHardwareTag;
    appScope: string;
    bytes: Uint8Array;
    fileName: string;
    meta?: Record<string, unknown>;
  }): Promise<CommunityPlaceholderItem> {
    const form = new FormData();
    form.set('type', input.type);
    form.set('title', input.title);
    form.set('desc', input.desc);
    form.set('boardScope', input.boardScope);
    form.set('appScope', input.appScope);
    if (input.meta) {
      form.set('metaJson', JSON.stringify(input.meta));
    }
    form.set(
      'file',
      new File([new Uint8Array(input.bytes)], input.fileName, {
        type: 'application/octet-stream',
      }),
    );
    const data = await apiFetch<{ item: BackendCommunityItem }>(
      '/v1/community/items',
      { method: 'POST', body: form },
    );
    return mapCommunityItem(data.item);
  }

  async toggleLike(id: number): Promise<{ liked: boolean; likesCount: number }> {
    return apiFetch<{ liked: boolean; likesCount: number }>(
      `/v1/community/items/${id}/like`,
      { method: 'POST' },
    );
  }

  async recordDownload(id: number): Promise<{ downloadsCount: number }> {
    return apiFetch<{ downloadsCount: number }>(
      `/v1/community/items/${id}/download`,
      { method: 'POST' },
    );
  }

  async deleteCommunityItem(id: number): Promise<void> {
    await apiFetch(`/v1/community/items/${id}`, { method: 'DELETE' });
  }

  // ---------- 管理员接口 ----------

  async adminListFirmwareApps(boardId?: string): Promise<FirmwareAppRecord[]> {
    const qs = boardId ? `?boardId=${encodeURIComponent(boardId)}` : '';
    const data = await apiFetch<{ items: FirmwareAppRecord[] }>(
      `/v1/admin/firmware-apps${qs}`,
    );
    return data.items;
  }

  async adminCreateFirmwareApp(input: {
    firmwareId: string;
    boardId: string;
    appId: string;
    panelId: string;
    displayName: string;
    summary: string;
  }): Promise<FirmwareAppRecord> {
    const data = await apiFetch<{ item: FirmwareAppRecord }>(
      '/v1/admin/firmware-apps',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      },
    );
    return data.item;
  }

  async adminListFirmwares(boardId?: string): Promise<AdminFirmwareRecord[]> {
    const qs = boardId ? `?boardId=${encodeURIComponent(boardId)}` : '';
    const data = await apiFetch<{ items: AdminFirmwareRecord[] }>(
      `/v1/admin/firmwares${qs}`,
    );
    return data.items;
  }

  async adminUploadFirmware(input: {
    firmwareId: string;
    channel: 'stable' | 'beta';
    version: string;
    summary: string;
    releaseNotes: string;
    setLatest: boolean;
    file: File;
  }): Promise<AdminFirmwareRecord> {
    const form = new FormData();
    form.set('firmwareId', input.firmwareId);
    form.set('channel', input.channel);
    form.set('version', input.version);
    form.set('summary', input.summary);
    form.set('releaseNotes', input.releaseNotes);
    form.set('setLatest', input.setLatest ? 'true' : 'false');
    form.set('file', input.file);

    const data = await apiFetch<{ item: AdminFirmwareRecord }>(
      '/v1/admin/firmwares',
      { method: 'POST', body: form },
    );
    return data.item;
  }

  async adminUpdateFirmware(
    id: number,
    patch: {
      channel?: 'stable' | 'beta';
      isLatest?: boolean;
      status?: 'published' | 'yanked';
    },
  ): Promise<AdminFirmwareRecord> {
    const data = await apiFetch<{ item: AdminFirmwareRecord }>(
      `/v1/admin/firmwares/${id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      },
    );
    return data.item;
  }

  async adminListCommunityItems(): Promise<AdminCommunityItemRecord[]> {
    const data = await apiFetch<{ items: AdminCommunityItemRecord[] }>(
      '/v1/admin/community/items',
    );
    return data.items;
  }

  async adminUpdateCommunityItem(
    id: number,
    patch: { status?: 'published' | 'hidden'; featured?: boolean },
  ): Promise<void> {
    await apiFetch(`/v1/admin/community/items/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
  }

  async adminDeleteCommunityItem(id: number): Promise<void> {
    await apiFetch(`/v1/admin/community/items/${id}`, { method: 'DELETE' });
  }

  async adminListUsers(): Promise<AdminUserRecord[]> {
    const data = await apiFetch<{ items: AdminUserRecord[] }>('/v1/admin/users');
    return data.items;
  }

  async adminUpdateUser(
    id: number,
    patch: { newPassword?: string; isBanned?: boolean; role?: 'user' | 'admin' },
  ): Promise<void> {
    await apiFetch(`/v1/admin/users/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
  }

  async listDownloads(): Promise<DownloadFileRecord[]> {
    const data = await apiFetch<{ items: DownloadFileRecord[] }>('/v1/downloads');
    return data.items;
  }

  getDownloadFileUrl(item: DownloadFileRecord): string {
    const base = getCloudApiBase().replace(/\/+$/, '');
    return `${base}${item.directDownloadPath}`;
  }

  getDownloadImageUrl(img: { directPath: string }): string {
    const base = getCloudApiBase().replace(/\/+$/, '');
    return `${base}${img.directPath}`;
  }

  async adminListDownloads(): Promise<DownloadFileRecord[]> {
    const data = await apiFetch<{ items: DownloadFileRecord[] }>('/v1/admin/downloads');
    return data.items;
  }

  async adminUploadDownload(payload: {
    file: File;
    fileName?: string;
    description?: string;
    websiteUrl?: string;
    githubUrl?: string;
    images?: File[];
    sortOrder?: number;
  }): Promise<DownloadFileRecord> {
    const form = new FormData();
    form.append('file', payload.file);
    if (payload.fileName?.trim()) form.append('fileName', payload.fileName.trim());
    if (payload.description !== undefined) form.append('description', payload.description.trim());
    if (payload.websiteUrl?.trim()) form.append('websiteUrl', payload.websiteUrl.trim());
    if (payload.githubUrl?.trim()) form.append('githubUrl', payload.githubUrl.trim());
    if (payload.images?.length) {
      for (const img of payload.images) {
        form.append('images', img);
      }
    }
    if (payload.sortOrder !== undefined) form.append('sortOrder', String(payload.sortOrder));
    const data = await apiFetch<{ item: DownloadFileRecord }>('/v1/admin/downloads', {
      method: 'POST',
      body: form,
    });
    return data.item;
  }

  async adminUpdateDownload(
    id: number,
    payload: {
      file?: File;
      fileName?: string;
      description?: string;
      websiteUrl?: string;
      githubUrl?: string;
      keepImageSha256s?: string[];
      images?: File[];
      sortOrder?: number;
    },
  ): Promise<DownloadFileRecord> {
    const needsMultipart =
      Boolean(payload.file) ||
      Boolean(payload.images?.length) ||
      payload.keepImageSha256s !== undefined;
    if (needsMultipart) {
      const form = new FormData();
      if (payload.file) form.append('file', payload.file);
      if (payload.fileName !== undefined) form.append('fileName', payload.fileName.trim());
      if (payload.description !== undefined) form.append('description', payload.description.trim());
      if (payload.websiteUrl !== undefined) form.append('websiteUrl', payload.websiteUrl.trim());
      if (payload.githubUrl !== undefined) form.append('githubUrl', payload.githubUrl.trim());
      if (payload.keepImageSha256s !== undefined) {
        form.append('keepImageSha256s', JSON.stringify(payload.keepImageSha256s));
      }
      if (payload.images?.length) {
        for (const img of payload.images) {
          form.append('images', img);
        }
      }
      if (payload.sortOrder !== undefined) form.append('sortOrder', String(payload.sortOrder));
      const data = await apiFetch<{ item: DownloadFileRecord }>(`/v1/admin/downloads/${id}`, {
        method: 'PATCH',
        body: form,
      });
      return data.item;
    }
    const data = await apiFetch<{ item: DownloadFileRecord }>(`/v1/admin/downloads/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: payload.fileName,
        description: payload.description,
        websiteUrl: payload.websiteUrl,
        githubUrl: payload.githubUrl,
        sortOrder: payload.sortOrder,
      }),
    });
    return data.item;
  }

  async adminDeleteDownload(id: number): Promise<void> {
    await apiFetch(`/v1/admin/downloads/${id}`, { method: 'DELETE' });
  }
}

export const httpCloudProvider = new HttpCloudProvider();
