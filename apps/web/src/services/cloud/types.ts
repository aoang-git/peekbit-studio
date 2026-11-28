import type { PreviewScreenMode, SpriteName } from '@/types/workbench';

export type CommunityItemType = 'theme' | 'pack' | 'gif' | 'font';
export type CommunityHardwareTag = 'bar-279' | 'mini-169' | 'both';

export interface FirmwareCatalogItem {
  id: string;
  boardId: string;
  appId: 'clock-agent-frames' | 'clock-agent-proc' | 'hw-monitor';
  name: string;
  version: string;
  summary: string;
  downloadUrl?: string;
}

export interface CommunityPlaceholderItem {
  id: number;
  type: CommunityItemType;
  title: string;
  user: string;
  hue: number;
  hw: CommunityHardwareTag;
  fwHint: string;
  likes: number;
  downloads: number;
  featured?: boolean;
  hot?: boolean;
  desc: string;
  includes: string[];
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
}

/**
 * 云端服务抽象层（ICloudProvider）：
 * 第一阶段社区资源与在线固件列表仅作静态占位展示，后期接入正式服务器时替换此 Provider 即可。
 */
export interface ICloudProvider {
  listFirmwares(boardId: string): Promise<FirmwareCatalogItem[]>;
  listCommunityItems(): Promise<CommunityPlaceholderItem[]>;
}
