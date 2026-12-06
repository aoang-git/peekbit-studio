import type { AppearanceConfig, PreviewScreenMode, SpriteName } from '@/types/workbench';

export type CommunityItemType = 'theme' | 'pack' | 'gif' | 'font';
export type CommunityHardwareTag = 'bar-279' | 'mini-169' | 'both';

export interface ResolvedCommunityFont {
  slotIndex: 0 | 1;
  name: string;
  sfntBytes?: Uint8Array;
  crc32c?: number;
  glyphUrls?: string[];
  previewStripUrl?: string;
  fontFamily?: string;
  fontGradient?: string;
}

export interface ResolvedCommunityMedia {
  slotIndex: number;
  name?: string;
  fps: number;
  isGif: boolean;
  previewUrls?: string[];
  sprite?: SpriteName;
  paletteRgb565?: Uint16Array;
  frames?: Uint8Array[];
  encodedBytes?: number;
}

export interface ResolvedCommunityPayload {
  status: 'loading' | 'ready' | 'error';
  config?: AppearanceConfig;
  customFonts: ResolvedCommunityFont[];
  mediaItems: ResolvedCommunityMedia[];
  error?: string;
}

export interface CloudUser {
  id: number;
  username: string;
  role: 'user' | 'admin';
}

export interface FirmwareAppRecord {
  firmwareId: string;
  boardId: string;
  appId: string;
  panelId: string;
  displayName: string;
  summary: string;
  sortOrder: number;
  isActive: number;
  createdAt: number;
}

export interface FirmwareCatalogItem {
  id: string | number;
  firmwareId?: string;
  boardId: string;
  appId: 'clock-agent-frames' | 'clock-agent-proc' | 'hw-monitor';
  panelId?: string;
  name: string;
  channel?: 'stable' | 'beta';
  version: string;
  summary: string;
  releaseNotes?: string;
  isLatest?: boolean;
  fileSha256?: string;
  fileSize?: number;
  downloadUrl?: string;
  directDownloadPath?: string;
}

export interface CommunityPlaceholderItem {
  id: number;
  type: CommunityItemType;
  title: string;
  user: string;
  authorId?: number;
  hue: number;
  hw: CommunityHardwareTag;
  appScope?: string;
  fwHint: string;
  likes: number;
  downloads: number;
  featured?: boolean;
  hot?: boolean;
  likedByMe?: boolean;
  desc: string;
  includes: string[];
  payloadUrl?: string;
  directPayloadPath?: string;
  payloadSize?: number;
  createdAt?: number;
  cfg?: {
    mode?: PreviewScreenMode;
    av?: 'face' | SpriteName;
    cardEnabled?: boolean;
    tb?: string;
    fa?: string;
    time?: string;
  };
  sprites?: SpriteName[];
  gifBadge?: string;
  fontFamily?: string;
  fontGradient?: string;
  mockFonts?: Array<{ name: string; fontFamily: string; fontGradient?: string }>;
}

export interface AdminFirmwareRecord {
  id: number;
  firmwareId: string;
  boardId: string;
  appId: string;
  panelId: string;
  channel: 'stable' | 'beta';
  version: string;
  buildVer: number;
  securityVer: number;
  minBootVer: number;
  imageLen: number;
  fileSha256: string;
  fileSize: number;
  summary: string;
  releaseNotes: string;
  isLatest: boolean;
  status: 'published' | 'yanked';
  downloadUrl: string;
  createdAt: number;
}

export interface AdminCommunityItemRecord {
  id: number;
  type: CommunityItemType;
  title: string;
  desc: string;
  authorId: number;
  user: string;
  boardScope: CommunityHardwareTag;
  appScope: string;
  payloadSize: number;
  likesCount: number;
  downloadsCount: number;
  featured: boolean;
  status: 'published' | 'hidden';
  createdAt: number;
}

export interface AdminUserRecord {
  id: number;
  username: string;
  role: 'user' | 'admin';
  isBanned: boolean;
  itemsCount: number;
  createdAt: number;
  lastLoginAt: number | null;
}

export interface DownloadImageRecord {
  sha256: string;
  mimeType: string;
  url: string;
  directPath: string;
}

export interface DownloadLinkRecord {
  label: string;
  url: string;
}

export interface DownloadFileRecord {
  id: number;
  fileName: string;
  description: string;
  mimeType: string;
  fileSha256: string;
  fileSize: number;
  websiteUrl?: string;
  githubUrl?: string;
  links?: DownloadLinkRecord[];
  images?: DownloadImageRecord[];
  downloadsCount: number;
  sortOrder: number;
  downloadUrl: string;
  directDownloadPath: string;
  createdAt: number;
  updatedAt: number;
}

/**
 * 云端服务抽象层（ICloudProvider）
 */
export interface ICloudProvider {
  listFirmwares(boardId: string): Promise<FirmwareCatalogItem[]>;
  listCommunityItems(): Promise<CommunityPlaceholderItem[]>;
}
