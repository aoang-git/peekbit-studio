import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Download,
  Heart,
  Image as ImageIcon,
  Play,
  Plus,
  Trash2,
  Type,
  Zap,
} from 'lucide-react';
import {
  BoardRegistry,
  customSlotIndexFromWireId,
  type BoardManifest,
} from '@peekbit/protocol';
import { PixelSprite } from '@/components/PixelSprite';
import { ScreenPreview } from '@/components/ScreenPreview';
import { useCommunityPayloads } from '@/services/cloud/useCommunityPayloads';
import type {
  CloudUser,
  CommunityHardwareTag,
  CommunityPlaceholderItem,
  ResolvedCommunityFont,
  ResolvedCommunityMedia,
  ResolvedCommunityPayload,
} from '@/services/cloud/types';

export type CommunityCategoryTab = 'all' | 'gif' | 'font';

interface CommunityPanelProps {
  items: CommunityPlaceholderItem[];
  selectedBoard: BoardManifest | null;
  searchQuery: string;
  currentUser: CloudUser | null;
  isOfflineFallback?: boolean;
  onToggleLike: (item: CommunityPlaceholderItem) => void;
  onDeleteItem: (item: CommunityPlaceholderItem) => void;
  onLoadItemToWorkspace: (
    item: CommunityPlaceholderItem,
    resolved?: ResolvedCommunityPayload,
  ) => void;
  onAppendCommunityMedia: (
    item: CommunityPlaceholderItem,
    media: ResolvedCommunityMedia,
  ) => void;
  onAppendCommunityFont: (
    item: CommunityPlaceholderItem,
    font: ResolvedCommunityFont,
  ) => void;
}

function fmtCount(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1)}w`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

/**
 * 轻量帧动画 Hook：让多帧 SGPK GIF 直接在社区页面循环播放
 */
function useAnimatedFrameUrl(urls?: string[], fps = 8): string | undefined {
  const [frameIdx, setFrameIdx] = useState(0);
  const count = urls?.length ?? 0;

  useEffect(() => {
    setFrameIdx(0);
    if (count <= 1) return;
    const safeFps = Math.max(1, Math.min(20, fps || 8));
    const timer = window.setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % count);
    }, Math.round(1000 / safeFps));
    return () => window.clearInterval(timer);
  }, [count, fps, urls]);

  if (!urls || count === 0) return undefined;
  return urls[frameIdx % count];
}

function AnimatedMediaThumb({
  media,
  size = 'tile',
}: {
  media: ResolvedCommunityMedia;
  size?: 'tile' | 'card';
}) {
  const frameUrl = useAnimatedFrameUrl(media.previewUrls, media.fps);
  const frameCount = media.frames?.length ?? media.previewUrls?.length ?? 1;

  return (
    <div className={`cm-media-box ${size}`}>
      {frameUrl ? (
        <img
          src={frameUrl}
          alt={media.name || '媒体素材'}
          className="cm-media-img"
          draggable={false}
        />
      ) : media.sprite ? (
        <div className={`cm-media-spr${media.isGif ? ' anim' : ''}`}>
          <PixelSprite name={media.sprite} />
        </div>
      ) : null}

      {media.isGif && (
        <span className="cm-gif-pill">
          <Play style={{ width: 9, height: 9, fill: 'currentColor' }} />
          {frameCount > 1 ? `${frameCount}帧` : 'GIF'}
          {media.fps > 0 && size === 'card' ? ` · ${media.fps}fps` : ''}
        </span>
      )}
    </div>
  );
}

function InteractiveMediaTile({
  media,
  onAppend,
}: {
  media: ResolvedCommunityMedia;
  onAppend: () => void;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [anchor, setAnchor] = useState<{
    x: number;
    y: number;
    placeBelow: boolean;
  } | null>(null);
  const frameUrl = useAnimatedFrameUrl(media.previewUrls, media.fps);
  const frameCount = media.frames?.length ?? media.previewUrls?.length ?? 1;

  const handleEnter = () => {
    const el = wrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const placeBelow = rect.top < 175;
    setAnchor({
      x: rect.left + rect.width / 2,
      y: placeBelow ? rect.bottom + 10 : rect.top - 10,
      placeBelow,
    });
  };

  return (
    <div
      ref={wrapRef}
      className="cm-media-tile-wrap"
      onMouseEnter={handleEnter}
      onMouseLeave={() => setAnchor(null)}
    >
      <AnimatedMediaThumb media={media} size="tile" />
      <button
        type="button"
        className="cm-media-dl-badge"
        title="追加到媒体槽"
        aria-label="追加到媒体槽"
        onClick={(e) => {
          e.stopPropagation();
          setAnchor(null);
          onAppend();
        }}
      >
        <Download style={{ width: 10, height: 10 }} />
      </button>

      {anchor &&
        createPortal(
          <div
            className={`cm-media-popover${anchor.placeBelow ? ' below' : ''}`}
            style={{ left: anchor.x, top: anchor.y }}
          >
            <div className="cm-media-popover-stage">
              {frameUrl ? (
                <img
                  src={frameUrl}
                  alt={media.name || '媒体预览'}
                  className="cm-media-popover-img"
                  draggable={false}
                />
              ) : media.sprite ? (
                <div className={`cm-media-spr${media.isGif ? ' anim' : ''}`}>
                  <PixelSprite name={media.sprite} />
                </div>
              ) : null}
            </div>
            <div className="cm-media-popover-meta">
              <span>
                {media.isGif
                  ? `${frameCount > 1 ? `${frameCount} 帧 ` : ''}GIF${media.fps > 0 ? ` · ${media.fps}fps` : ''}`
                  : '静态图片'}
              </span>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

/**
 * 使用实际字体（SFNT v2 真实 1bpp 点阵或字体族）渲染时钟预览：
 * - 非紧凑（独立字体卡）：纯黑时钟舞台 + 0-9 全字形
 * - 紧凑（主题卡内联方案 B）：轻量灰底条，不与顶部主屏抢视觉重心
 */
function FontClockPreview({
  font,
  compact = false,
  onAppend,
}: {
  font: ResolvedCommunityFont;
  compact?: boolean;
  onAppend?: () => void;
}) {
  const hasGlyphs = Boolean(font.glyphUrls && font.glyphUrls.length === 10);
  const clockDigits = [0, 1, 4, 8];

  if (compact) {
    return (
      <div
        className={`cm-font-chip${onAppend ? ' interactive' : ''}`}
        title={onAppend ? `点击追加「${font.name || '自定义字体'}」到控制台` : font.name || '自定义字体'}
        role={onAppend ? 'button' : undefined}
        tabIndex={onAppend ? 0 : undefined}
        onClick={onAppend}
        onKeyDown={
          onAppend
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onAppend();
                }
              }
            : undefined
        }
      >
        <div className="cm-font-clock compact">
          {hasGlyphs ? (
            <>
              <img src={font.glyphUrls![clockDigits[0]]} alt="0" className="cm-glyph" />
              <img src={font.glyphUrls![clockDigits[1]]} alt="1" className="cm-glyph" />
              <span className="cm-glyph-colon" aria-hidden="true">
                <i />
                <i />
              </span>
              <img src={font.glyphUrls![clockDigits[2]]} alt="4" className="cm-glyph" />
              <img src={font.glyphUrls![clockDigits[3]]} alt="8" className="cm-glyph" />
            </>
          ) : (
            <span
              className="cm-font-css-inline"
              style={{ fontFamily: font.fontFamily || "'Chakra Petch'" }}
            >
              01:48
            </span>
          )}
        </div>
        {font.name && <span className="cm-font-chip-name">{font.name}</span>}
        {onAppend && (
          <span className="cm-font-dl" aria-hidden="true">
            <Download style={{ width: 12, height: 12 }} />
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="cm-font-stage">
      <div className="cm-font-clock">
        {hasGlyphs ? (
          <>
            <img src={font.glyphUrls![clockDigits[0]]} alt="0" className="cm-glyph" />
            <img src={font.glyphUrls![clockDigits[1]]} alt="1" className="cm-glyph" />
            <span className="cm-glyph-colon" aria-hidden="true">
              <i />
              <i />
            </span>
            <img src={font.glyphUrls![clockDigits[2]]} alt="4" className="cm-glyph" />
            <img src={font.glyphUrls![clockDigits[3]]} alt="8" className="cm-glyph" />
          </>
        ) : (
          <div
            className="cm-font-css-clock"
            style={{
              fontFamily: font.fontFamily || "'Chakra Petch'",
              ['--g' as string]: font.fontGradient ?? 'linear-gradient(#ffffff, #ffffff)',
            }}
          >
            01:48
          </div>
        )}
      </div>

      <div className="cm-font-digits">
        {hasGlyphs ? (
          font.glyphUrls!.map((url, d) => (
            <img key={d} src={url} alt={String(d)} className="cm-glyph-mini" />
          ))
        ) : (
          <span
            className="cm-font-css-digits"
            style={{ fontFamily: font.fontFamily || "'Chakra Petch'" }}
          >
            0 1 2 3 4 5 6 7 8 9
          </span>
        )}
      </div>
    </div>
  );
}

const CAROUSEL_MODES: Array<{ id: 'home' | 'face' | 'agent'; label: string }> = [
  { id: 'home', label: '主时钟' },
  { id: 'face', label: '带表情' },
  { id: 'agent', label: 'Agent' },
];

/**
 * 3 屏自动轮播实时预览（主时钟 / 带表情 / Agent），底部 3 个指示点支持点击切换，悬停暂停轮播
 */
function SwitchableScreenPreview({
  board,
  item,
  resolved,
}: {
  board: BoardManifest;
  item: CommunityPlaceholderItem;
  resolved?: ResolvedCommunityPayload;
}) {
  const initialIdx = Math.max(
    0,
    CAROUSEL_MODES.findIndex((m) => m.id === (item.cfg?.mode ?? 'home')),
  );
  const [slideIdx, setSlideIdx] = useState(initialIdx);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % CAROUSEL_MODES.length);
    }, 3400);
    return () => window.clearInterval(timer);
  }, [paused]);

  const activeMode = CAROUSEL_MODES[slideIdx].id;
  const cfg = resolved?.config;
  const timeText = item.cfg?.time ?? '014829';

  // 若配置选用了自定义字库槽 1(skin=2) 或槽 2(skin=3)，则传入真实点阵字形
  const activeGlyphUrls = useMemo(() => {
    if (!resolved) return undefined;
    if (cfg?.skin === 2) {
      return resolved.customFonts.find((f) => f.slotIndex === 0)?.glyphUrls;
    }
    if (cfg?.skin === 3) {
      return resolved.customFonts.find((f) => f.slotIndex === 1)?.glyphUrls;
    }
    return undefined;
  }, [cfg?.skin, resolved]);

  // 选取播放列表里的首个自定义媒体槽，否则回退为首个附带媒体槽（支持 GIF 实时播放）
  const featuredMedia = useMemo(() => {
    if (!resolved || resolved.mediaItems.length === 0) return undefined;
    const plan = cfg?.minuteFacePlan ?? [];
    for (const wireId of plan) {
      const slotIdx = customSlotIndexFromWireId(wireId);
      if (slotIdx !== null) {
        const hit = resolved.mediaItems.find((m) => m.slotIndex === slotIdx);
        if (hit) return hit;
      }
    }
    return resolved.mediaItems[0];
  }, [cfg?.minuteFacePlan, resolved]);

  const animatedFaceUrl = useAnimatedFrameUrl(
    featuredMedia?.previewUrls,
    featuredMedia?.fps,
  );

  const fallbackOverride = !cfg ? item.cfg : undefined;
  const faceSpriteOverride =
    !animatedFaceUrl && featuredMedia?.sprite
      ? { ...(fallbackOverride ?? {}), av: featuredMedia.sprite }
      : fallbackOverride;

  return (
    <div
      className="cm-switch-prev"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div
        className="cm-screen-row clickable"
        role="button"
        tabIndex={0}
        title={`当前：${CAROUSEL_MODES[slideIdx].label}（点击切换下一屏）`}
        onClick={() => setSlideIdx((prev) => (prev + 1) % CAROUSEL_MODES.length)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setSlideIdx((prev) => (prev + 1) % CAROUSEL_MODES.length);
          }
        }}
      >
        <ScreenPreview
          board={board}
          timeText={timeText}
          config={cfg}
          modeOverride={activeMode}
          override={activeMode === 'home' ? fallbackOverride : faceSpriteOverride}
          customGlyphUrls={activeGlyphUrls}
          customFaceUrl={activeMode === 'home' ? undefined : animatedFaceUrl}
        />
      </div>
      <div className="cm-carousel-dots" role="tablist" aria-label="界面预览切换">
        {CAROUSEL_MODES.map((m, idx) => (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={slideIdx === idx}
            aria-label={m.label}
            title={m.label}
            className={`cm-dot${slideIdx === idx ? ' active' : ''}`}
            onClick={() => setSlideIdx(idx)}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * 响应式多列瀑布流容器：按顺序分列，高度完全自适应且保持排序阅读顺序
 */
function MasonryGrid({
  minColWidth,
  gap = 14,
  children,
}: {
  minColWidth: number;
  gap?: number;
  children: ReactNode[];
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [colCount, setColCount] = useState(3);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w <= 0) return;
      const next = Math.max(1, Math.floor((w + gap) / (minColWidth + gap)));
      setColCount((prev) => (prev === next ? prev : next));
    };
    update();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [minColWidth, gap]);

  const columns = useMemo(() => {
    const cols: ReactNode[][] = Array.from({ length: colCount }, () => []);
    children.forEach((child, idx) => {
      cols[idx % colCount].push(child);
    });
    return cols;
  }, [children, colCount]);

  return (
    <div ref={wrapRef} className="cm-masonry" style={{ gap }}>
      {columns.map((col, idx) => (
        <div key={idx} className="cm-masonry-col" style={{ gap }}>
          {col}
        </div>
      ))}
    </div>
  );
}

export function CommunityPanel({
  items,
  selectedBoard,
  searchQuery,
  currentUser,
  isOfflineFallback = false,
  onToggleLike,
  onDeleteItem,
  onLoadItemToWorkspace,
  onAppendCommunityMedia,
  onAppendCommunityFont,
}: CommunityPanelProps) {
  const [category, setCategory] = useState<CommunityCategoryTab>('all');
  const [hwFilter, setHwFilter] = useState<'all' | 'bar-279' | 'mini-169'>('all');
  const [compatOnly, setCompatOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'hot' | 'dl' | 'new'>('hot');

  const myBoardId = selectedBoard?.boardId ?? 'bar-279';
  const barBoard = BoardRegistry.requireById('bar-279');
  const miniBoard = BoardRegistry.requireById('mini-169');

  const payloads = useCommunityPayloads(items);

  const baseFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = items.filter((item) => {
      if (hwFilter !== 'all' && item.hw !== hwFilter && item.hw !== 'both') return false;
      if (compatOnly && item.hw !== 'both' && item.hw !== myBoardId) return false;
      if (q && !(item.title + item.user + item.desc).toLowerCase().includes(q)) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'dl') return b.downloads - a.downloads;
      if (sortBy === 'new') return (b.createdAt ?? b.id) - (a.createdAt ?? a.id);
      if (Boolean(b.featured) !== Boolean(a.featured)) return b.featured ? 1 : -1;
      return b.likes - a.likes;
    });
  }, [items, hwFilter, compatOnly, sortBy, searchQuery, myBoardId]);

  // 抽离所有媒体卡片（来自独立 gif 及 pack 中的 facePack，不暴露来源主题包）
  const extractedMediaCards = useMemo(() => {
    const list: Array<{
      key: string;
      item: CommunityPlaceholderItem;
      media: ResolvedCommunityMedia;
    }> = [];
    for (const item of baseFiltered) {
      const resolved = payloads[item.id];
      if (!resolved || resolved.mediaItems.length === 0) continue;
      resolved.mediaItems.forEach((media, idx) => {
        list.push({
          key: `${item.id}-m-${media.slotIndex}-${idx}`,
          item,
          media,
        });
      });
    }
    return list;
  }, [baseFiltered, payloads]);

  // 抽离所有字体卡片（来自独立 font 及 pack 中的 fontPack / fontPack2，不暴露来源主题包）
  const extractedFontCards = useMemo(() => {
    const list: Array<{
      key: string;
      item: CommunityPlaceholderItem;
      font: ResolvedCommunityFont;
    }> = [];
    for (const item of baseFiltered) {
      const resolved = payloads[item.id];
      if (!resolved || resolved.customFonts.length === 0) continue;
      resolved.customFonts.slice(0, 2).forEach((font, idx) => {
        list.push({
          key: `${item.id}-f-${font.slotIndex}-${idx}`,
          item,
          font,
        });
      });
    }
    return list;
  }, [baseFiltered, payloads]);

  const hwLabel = (hw: CommunityHardwareTag) => {
    if (hw === 'bar-279') return 'BAR';
    if (hw === 'mini-169') return '1.69″';
    return '双硬件';
  };

  const hwCss = (hw: CommunityHardwareTag) =>
    hw === 'bar-279' ? 'bar' : hw === 'mini-169' ? 'sq' : 'both';

  const renderCardMeta = (item: CommunityPlaceholderItem, showDelete: boolean) => {
    const liked = Boolean(item.likedByMe);
    const canDelete =
      showDelete &&
      Boolean(currentUser) &&
      Boolean(item.directPayloadPath) &&
      (currentUser?.role === 'admin' || currentUser?.id === item.authorId);

    return (
      <div className="card-meta">
        <span className="user">
          <i className="ava" style={{ ['--h' as string]: item.hue }}>
            {item.user[0]}
          </i>
          <em>{item.user}</em>
        </span>
        <button
          className={`stat like${liked ? ' on' : ''}`}
          onClick={() => onToggleLike(item)}
        >
          <Heart
            style={{ width: 13, height: 13 }}
            fill={liked ? 'currentColor' : 'none'}
          />
          <span>{fmtCount(item.likes)}</span>
        </button>
        <span className="stat">
          <Download style={{ width: 13, height: 13 }} />
          {fmtCount(item.downloads)}
        </span>
        {canDelete && (
          <button
            className="stat"
            title="删除该作品"
            style={{ color: 'var(--danger)' }}
            onClick={() => onDeleteItem(item)}
          >
            <Trash2 style={{ width: 12, height: 12 }} />
          </button>
        )}
      </div>
    );
  };

  const anyLoading = baseFiltered.some((it) => payloads[it.id]?.status === 'loading');

  return (
    <section className="panel community">
      <div className="panel-head">
        <div>
          <div className="eyebrow">02 · Community</div>
          <h2>社区分享</h2>
        </div>
        <span className="chip" style={{ marginLeft: 'auto', alignSelf: 'center' }}>
          {isOfflineFallback ? '离线示例模式' : '云端直连 · 上传即显示'}
        </span>
      </div>

      <div className="cm-toolbar">
        <div className="tabs">
          {(
            [
              ['all', '全部'],
              ['gif', '图片 / GIF'],
              ['font', '字体'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              className={category === k ? 'active' : ''}
              onClick={() => setCategory(k)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="seg">
          {(
            [
              ['all', '全部硬件'],
              ['bar-279', 'BAR 横条屏'],
              ['mini-169', '1.69″ 方屏'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              className={hwFilter === k ? 'active' : ''}
              onClick={() => setHwFilter(k)}
            >
              {label}
            </button>
          ))}
        </div>

        <span className="spacer" />

        <label className="sw">
          <input
            type="checkbox"
            checked={compatOnly}
            onChange={(e) => setCompatOnly(e.target.checked)}
          />
          <span />
          只看兼容我的设备
        </label>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'hot' | 'dl' | 'new')}
        >
          <option value="hot">🔥 最多点赞</option>
          <option value="dl">⬇ 下载最多</option>
          <option value="new">🕒 最新上传</option>
        </select>
      </div>

      <div className="scroll pad">
        {category === 'all' ? (
          baseFiltered.length === 0 ? (
            <div className="fw-empty">
              暂无符合条件的云端作品；选择左侧硬件配置好外观/字体/GIF 后，可点「分享配置」发布第一个作品
            </div>
          ) : (
            <MasonryGrid minColWidth={300}>
              {baseFiltered.map((item) => {
                const isCompat = item.hw === 'both' || item.hw === myBoardId;
                const previewBoard = item.hw === 'mini-169' ? miniBoard : barBoard;
                const resolved = payloads[item.id];
                const isConfigItem = item.type === 'theme' || item.type === 'pack';
                const customFonts = resolved?.customFonts.slice(0, 2) ?? [];
                const mediaItems = resolved?.mediaItems ?? [];

                return (
                  <article
                    key={item.id}
                    className={`card cm-card${isCompat ? '' : ' dim'}`}
                  >
                    {/* 1. 头部预览：配置类为 3 屏实时预览；单字体为黑底时钟；单媒体为媒体网格 */}
                    {isConfigItem ? (
                      <div className="cm-prev-stage">
                        <SwitchableScreenPreview
                          board={previewBoard}
                          item={item}
                          resolved={resolved}
                        />
                        {item.hot && <span className="cm-hot-badge">热门</span>}
                      </div>
                    ) : item.type === 'font' ? (
                      <div className="cm-prev-stage solo">
                        {customFonts[0] ? (
                          <FontClockPreview font={customFonts[0]} />
                        ) : (
                          <div className="cm-loading-box">正在解码字库…</div>
                        )}
                        {item.hot && <span className="cm-hot-badge">热门</span>}
                      </div>
                    ) : (
                      <div className="cm-prev-stage solo">
                        {mediaItems.length > 0 ? (
                          <div className="cm-media-grid">
                            {mediaItems.map((m, idx) => (
                              <AnimatedMediaThumb
                                key={`${m.slotIndex}-${idx}`}
                                media={m}
                                size="tile"
                              />
                            ))}
                          </div>
                        ) : (
                          <div className="cm-loading-box">
                            {resolved?.status === 'loading' ? '正在解码媒体…' : '暂无媒体槽'}
                          </div>
                        )}
                        {item.hot && <span className="cm-hot-badge">热门</span>}
                      </div>
                    )}

                    {/* 2. 轻量资源直出区（方案 B）：无冗余标题栏，浅底字体条 + 紧凑媒体行 */}
                    {isConfigItem && (customFonts.length > 0 || mediaItems.length > 0) && (
                      <div className="cm-assets-strip">
                        {customFonts.length > 0 && (
                          <div className="cm-strip-row">
                            <span className="cm-strip-ic" title="附带自定义字体">
                              <Type style={{ width: 12, height: 12 }} />
                            </span>
                            <div
                              className={`cm-fonts-inline${customFonts.length === 1 ? ' single' : ''}`}
                            >
                              {customFonts.map((f) => (
                                <FontClockPreview
                                  key={f.slotIndex}
                                  font={f}
                                  compact
                                  onAppend={() => onAppendCommunityFont(item, f)}
                                />
                              ))}
                            </div>
                          </div>
                        )}
                        {mediaItems.length > 0 && (
                          <div className="cm-strip-row">
                            <span className="cm-strip-ic" title={`附带 ${mediaItems.length} 个媒体槽`}>
                              <ImageIcon style={{ width: 12, height: 12 }} />
                            </span>
                            <div className="cm-media-strip">
                              {mediaItems.map((m, idx) => (
                                <InteractiveMediaTile
                                  key={`${m.slotIndex}-${idx}`}
                                  media={m}
                                  onAppend={() => onAppendCommunityMedia(item, m)}
                                />
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="card-body">
                      <div className="cm-title-row">
                        <h4>{item.title}</h4>
                        <span className={`cm-hw-pill ${hwCss(item.hw)}`}>
                          {hwLabel(item.hw)}
                        </span>
                      </div>
                      {item.desc && <p className="desc clamp-1" title={item.desc}>{item.desc}</p>}

                      {renderCardMeta(item, true)}

                      <div className="card-foot">
                        {!isCompat ? (
                          <span className="fit no">
                            <AlertTriangle style={{ width: 12, height: 12 }} />
                            与当前设备不同
                          </span>
                        ) : item.fwHint ? (
                          <span className="cm-fw-hint">{item.fwHint}</span>
                        ) : null}
                        <button
                          className={`btn sm cm-act-btn${isCompat ? ' compat' : ''}`}
                          onClick={() => onLoadItemToWorkspace(item, resolved)}
                        >
                          {isConfigItem ? (
                            <>
                              <Zap style={{ width: 13, height: 13 }} />
                              拉取到配置面板
                            </>
                          ) : item.type === 'font' ? (
                            <>
                              <Plus style={{ width: 13, height: 13 }} />
                              追加字库槽
                            </>
                          ) : (
                            <>
                              <Plus style={{ width: 13, height: 13 }} />
                              追加媒体槽
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </MasonryGrid>
          )
        ) : category === 'gif' ? (
          extractedMediaCards.length === 0 ? (
            <div className="fw-empty">
              {anyLoading
                ? '正在加载并解码社区图片 / GIF 资源…'
                : '暂无符合条件的图片 / GIF 素材'}
            </div>
          ) : (
            <MasonryGrid minColWidth={210}>
              {extractedMediaCards.map(({ key, item, media }) => {
                const isCompat = item.hw === 'both' || item.hw === myBoardId;
                return (
                  <article
                    key={key}
                    className={`card cm-asset-card${isCompat ? '' : ' dim'}`}
                  >
                    <div className="cm-asset-prev">
                      <AnimatedMediaThumb media={media} size="card" />
                    </div>
                    <div className="card-body compact">
                      {renderCardMeta(item, false)}
                      <div className="card-foot">
                        <span className={`fit ${isCompat ? 'muted' : 'no'}`}>
                          {!isCompat && <AlertTriangle style={{ width: 12, height: 12 }} />}
                          {media.isGif
                            ? `${media.frames?.length ?? 1} 帧 GIF`
                            : '静态图片'}
                        </span>
                        <button
                          className={`btn xs cm-act-btn${isCompat ? ' compat' : ''}`}
                          onClick={() => onAppendCommunityMedia(item, media)}
                        >
                          <Plus style={{ width: 12, height: 12 }} />
                          追加到媒体槽
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </MasonryGrid>
          )
        ) : extractedFontCards.length === 0 ? (
          <div className="fw-empty">
            {anyLoading
              ? '正在加载并解码社区字库资源…'
              : '暂无符合条件的字体素材'}
          </div>
        ) : (
          <MasonryGrid minColWidth={260}>
            {extractedFontCards.map(({ key, item, font }) => {
              const isCompat = item.hw === 'both' || item.hw === myBoardId;
              return (
                <article
                  key={key}
                  className={`card cm-asset-card${isCompat ? '' : ' dim'}`}
                >
                  <div className="cm-asset-prev font">
                    <FontClockPreview font={font} />
                  </div>
                  <div className="card-body compact">
                    <div className="cm-font-title">{font.name || '自定义字库'}</div>
                    {renderCardMeta(item, false)}
                    <div className="card-foot">
                      <span className={`fit ${isCompat ? 'muted' : 'no'}`}>
                        {!isCompat && <AlertTriangle style={{ width: 12, height: 12 }} />}
                        SFNT v2
                      </span>
                      <button
                        className={`btn xs cm-act-btn${isCompat ? ' compat' : ''}`}
                        onClick={() => onAppendCommunityFont(item, font)}
                      >
                        <Plus style={{ width: 12, height: 12 }} />
                        追加到字库槽
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </MasonryGrid>
        )}
      </div>
    </section>
  );
}
