import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Cpu,
  Download,
  Heart,
  Image as ImageIcon,
  Package,
  Palette,
  Play,
  Trash2,
  Type,
  Zap,
} from 'lucide-react';
import { BoardRegistry, type BoardManifest } from '@peekbit/protocol';
import { DeviceCase } from '@/components/DeviceCase';
import { PixelSprite } from '@/components/PixelSprite';
import { ScreenPreview } from '@/components/ScreenPreview';
import type {
  CloudUser,
  CommunityHardwareTag,
  CommunityItemType,
  CommunityPlaceholderItem,
} from '@/services/cloud/types';

interface CommunityPanelProps {
  items: CommunityPlaceholderItem[];
  selectedBoard: BoardManifest | null;
  searchQuery: string;
  currentUser: CloudUser | null;
  isOfflineFallback?: boolean;
  onToggleLike: (item: CommunityPlaceholderItem) => void;
  onDeleteItem: (item: CommunityPlaceholderItem) => void;
  onLoadItemToWorkspace: (item: CommunityPlaceholderItem) => void;
}

const TYPE_META: Record<CommunityItemType, { label: string }> = {
  theme: { label: '主题' },
  pack: { label: '配置包' },
  gif: { label: '图片 / GIF' },
  font: { label: '字体' },
};

function fmtCount(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1)}w`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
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
}: CommunityPanelProps) {
  const [typeFilter, setTypeFilter] = useState<'all' | CommunityItemType>('all');
  const [hwFilter, setHwFilter] = useState<'all' | 'bar-279' | 'mini-169'>('all');
  const [compatOnly, setCompatOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'hot' | 'dl' | 'new'>('hot');

  const myBoardId = selectedBoard?.boardId ?? 'bar-279';
  const barBoard = BoardRegistry.requireById('bar-279');
  const miniBoard = BoardRegistry.requireById('mini-169');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = items.filter((item) => {
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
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
  }, [items, typeFilter, hwFilter, compatOnly, sortBy, searchQuery, myBoardId]);

  const hwLabel = (hw: CommunityHardwareTag) => {
    if (hw === 'bar-279') return 'BAR 横条屏';
    if (hw === 'mini-169') return '1.69″ 方屏';
    return 'BAR + 1.69″';
  };

  const hwCss = (hw: CommunityHardwareTag) =>
    hw === 'bar-279' ? 'bar' : hw === 'mini-169' ? 'sq' : 'both';

  const renderTypeIcon = (type: CommunityItemType) => {
    const cls = { width: 11, height: 11 };
    if (type === 'theme') return <Palette style={cls} />;
    if (type === 'pack') return <Package style={cls} />;
    if (type === 'gif') return <ImageIcon style={cls} />;
    return <Type style={cls} />;
  };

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
              ['theme', '主题'],
              ['pack', '完整配置包'],
              ['gif', '图片 / GIF'],
              ['font', '字体'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              className={typeFilter === k ? 'active' : ''}
              onClick={() => setTypeFilter(k)}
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
        <div className="cards">
          {filtered.length === 0 ? (
            <div className="fw-empty" style={{ gridColumn: '1 / -1' }}>
              暂无符合条件的云端作品；选择左侧硬件配置好主题/字体/GIF 后，可点「分享配置」发布第一个作品
            </div>
          ) : (
            filtered.map((item) => {
              const isCompat = item.hw === 'both' || item.hw === myBoardId;
              const liked = Boolean(item.likedByMe);
              const canDelete =
                Boolean(currentUser) &&
                Boolean(item.directPayloadPath) &&
                (currentUser?.role === 'admin' || currentUser?.id === item.authorId);
              const previewBoard = item.hw === 'mini-169' ? miniBoard : barBoard;

              return (
                <article
                  key={item.id}
                  className={`card${item.featured ? ' feat' : ''}${isCompat ? '' : ' dim'}`}
                >
                  <div className="card-prev">
                    {item.type === 'theme' || item.type === 'pack' ? (
                      item.featured ? (
                        <DeviceCase
                          board={previewBoard}
                          caseColor={item.hw === 'mini-169' ? '#e9e7e2' : '#ff5b1c'}
                        >
                          <ScreenPreview
                            board={previewBoard}
                            timeText={item.cfg?.time ?? '014829'}
                            modeOverride={item.cfg?.mode ?? 'home'}
                            override={item.cfg}
                          />
                        </DeviceCase>
                      ) : (
                        <div className={`scr-frame ${item.hw === 'mini-169' ? 'sq' : 'bar'}`}>
                          <ScreenPreview
                            board={previewBoard}
                            timeText={item.cfg?.time ?? '014829'}
                            modeOverride={item.cfg?.mode ?? 'home'}
                            override={item.cfg}
                          />
                        </div>
                      )
                    ) : item.type === 'gif' ? (
                      <>
                        {item.sprites ? (
                          <div className="sp-grid">
                            {item.sprites.slice(0, 4).map((sp, i) => (
                              <span key={i} className="sp">
                                <PixelSprite name={sp} />
                              </span>
                            ))}
                          </div>
                        ) : (
                          <div className="sp-grid">
                            <span className="sp">
                              <PixelSprite name="ghost" />
                            </span>
                            <span className="sp">
                              <PixelSprite name="cat" />
                            </span>
                            <span className="sp">
                              <PixelSprite name="star" />
                            </span>
                            <span className="sp">
                              <PixelSprite name="heart" />
                            </span>
                          </div>
                        )}
                        {item.gifBadge && (
                          <span className="gif-badge">
                            <Play style={{ width: 10, height: 10 }} />
                            {item.gifBadge}
                          </span>
                        )}
                      </>
                    ) : (
                      <div className="font-wrap">
                        <div
                          className="font-prev"
                          style={{
                            fontFamily: item.fontFamily,
                            ['--g' as string]: item.fontGradient ?? 'linear-gradient(#fff,#fff)',
                          }}
                        >
                          01:48
                        </div>
                        <small>0123456789 :</small>
                      </div>
                    )}

                    <span className="type-tag">
                      {renderTypeIcon(item.type)}
                      {TYPE_META[item.type].label}
                    </span>
                    {item.hot && <span className="hot">本周热门</span>}
                  </div>

                  <div className={`compat ${hwCss(item.hw)}`}>
                    <Cpu style={{ width: 14, height: 14 }} />
                    适用 <b>{hwLabel(item.hw)}</b> 硬件
                    <span>{item.fwHint}</span>
                  </div>

                  <div className="card-body">
                    <h4>{item.title}</h4>
                    <p className="desc">{item.desc}</p>
                    <div className="incl">
                      {item.includes.map((inc) => (
                        <span key={inc} className="chip">
                          {inc}
                        </span>
                      ))}
                    </div>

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

                    <div className="card-foot">
                      {isCompat ? (
                        <>
                          <span className="fit ok">
                            <Check style={{ width: 13, height: 13 }} />
                            兼容你的设备
                          </span>
                          <button
                            className="btn primary sm"
                            onClick={() => onLoadItemToWorkspace(item)}
                          >
                            <Zap style={{ width: 13, height: 13 }} />
                            {item.type === 'font'
                              ? '载入字库槽'
                              : item.type === 'gif'
                                ? '追加媒体槽'
                                : item.type === 'theme'
                                  ? '套用主题配置'
                                  : '载入配置包'}
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="fit no">
                            <AlertTriangle style={{ width: 13, height: 13 }} />
                            与当前设备不同
                          </span>
                          <button
                            className="btn sm"
                            onClick={() => onLoadItemToWorkspace(item)}
                          >
                            <Download style={{ width: 13, height: 13 }} />
                            混搭载入
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}
