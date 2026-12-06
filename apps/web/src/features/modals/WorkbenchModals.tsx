import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  ExternalLink,
  Globe,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import {
  BoardRegistry,
  SFNT_TOTAL_BYTES,
  SGPK_HEIGHT,
  SGPK_WIDTH,
  type BoardManifest,
} from '@peekbit/protocol';
import { DeviceCase } from '@/components/DeviceCase';
import { ScreenPreview } from '@/components/ScreenPreview';
import { httpCloudProvider } from '@/services/cloud/httpProvider';
import {
  loadLocalTtfFont,
  loadTtfFontBytes,
  rasterizeFontToSfnt,
  type RasterizedSfntResult,
} from '@/services/font/rasterizer';
import {
  decodeImageOrGifBytes,
  decodeImageOrGifFile,
  drawCroppedFrameToSgpkCanvas,
  getCropViewportRect,
  quantizeFramesToSgpkSlot,
  sampleSourceFrames,
  type DecodedSourceMedia,
} from '@/services/media/quantizer';
import type {
  CloudUser,
  CommunityHardwareTag,
  CommunityItemType,
  DownloadFileRecord,
} from '@/services/cloud/types';
import type {
  AppearanceConfig,
  FontSlotItem,
  MediaCropAspect,
  MediaSlotItem,
} from '@/types/workbench';

const FONT_CHOICES = [
  { name: 'Chakra Petch', ff: "'Chakra Petch'", by: '官方 · 默认' },
  { name: 'Rajdhani', ff: "'Rajdhani'", by: '官方' },
  { name: 'Orbitron', ff: "'Orbitron'", by: '几何宽体' },
  { name: 'Silkscreen', ff: "'Silkscreen'", by: '像素点阵' },
  { name: 'Saira Condensed', ff: "'Saira Condensed'", by: '紧凑高字' },
  { name: 'JetBrains Mono', ff: "'JetBrains Mono'", by: '等宽代码' },
];

function formatDownloadSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function extractFileExtLabel(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  if (idx <= 0 || idx === fileName.length - 1) return 'FILE';
  return fileName.slice(idx + 1, idx + 6).toUpperCase();
}

export function DownloadsModal({
  open,
  isAdmin,
  onClose,
  onOpenAdminDownloads,
}: {
  open: boolean;
  isAdmin?: boolean;
  onClose: () => void;
  onOpenAdminDownloads?: () => void;
}) {
  const [items, setItems] = useState<DownloadFileRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setErrMsg(null);
    void httpCloudProvider
      .listDownloads()
      .then((list) => {
        if (!cancelled) setItems(list);
      })
      .catch((err) => {
        if (!cancelled) {
          setErrMsg(err instanceof Error ? err.message : '加载资源列表失败');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  if (!open) return null;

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
            <div className="eyebrow">Downloads</div>
            <h3>资源下载</h3>
          </div>
          {!loading && items.length > 0 && (
            <span className="chip mono" style={{ marginLeft: 10 }}>
              {items.length} 个文件
            </span>
          )}
          {isAdmin && onOpenAdminDownloads && (
            <button
              type="button"
              className="btn xs"
              style={{ marginLeft: 'auto', marginRight: 8 }}
              onClick={() => {
                onClose();
                onOpenAdminDownloads();
              }}
            >
              <Upload style={{ width: 12, height: 12 }} />
              管理文件
            </button>
          )}
          <button
            className="btn icon"
            style={{ marginLeft: isAdmin && onOpenAdminDownloads ? 0 : 'auto' }}
            onClick={onClose}
          >
            <X className="ic" />
          </button>
        </div>

        <div className="m-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {loading ? (
            <div className="muted" style={{ textAlign: 'center', padding: '28px 0', fontSize: 13 }}>
              正在加载文件列表…
            </div>
          ) : errMsg ? (
            <div style={{ textAlign: 'center', padding: '28px 0', fontSize: 13, color: 'var(--danger)' }}>
              {errMsg}
            </div>
          ) : items.length === 0 ? (
            <div className="muted" style={{ textAlign: 'center', padding: '32px 0', fontSize: 13 }}>
              暂无可下载文件
            </div>
          ) : (
            items.map((item) => {
              const ext = extractFileExtLabel(item.fileName);
              const href = httpCloudProvider.getDownloadFileUrl(item);
              const hasLinks = Boolean(item.websiteUrl || item.githubUrl);
              const hasImages = Boolean(item.images && item.images.length > 0);
              return (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                    padding: '12px 14px',
                    borderRadius: 12,
                    border: '1px solid var(--line)',
                    background: 'var(--panel-2)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div
                      className="mono"
                      style={{
                        minWidth: 44,
                        height: 36,
                        padding: '0 6px',
                        borderRadius: 9,
                        background: 'var(--accent-soft)',
                        color: 'var(--accent)',
                        border: '1px solid color-mix(in srgb, var(--accent) 32%, transparent)',
                        display: 'grid',
                        placeItems: 'center',
                        fontSize: 10.5,
                        fontWeight: 700,
                        flex: 'none',
                      }}
                    >
                      {ext}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        className="mono"
                        style={{
                          fontWeight: 700,
                          fontSize: 13.5,
                          color: 'var(--text)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                        title={item.fileName}
                      >
                        {item.fileName}
                      </div>
                      {item.description && (
                        <div
                          style={{
                            fontSize: 12,
                            color: 'var(--text-2)',
                            marginTop: 2,
                            lineHeight: 1.45,
                          }}
                        >
                          {item.description}
                        </div>
                      )}
                      {hasLinks && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
                          {item.websiteUrl && (
                            <a
                              href={item.websiteUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn xs ghost"
                              style={{ textDecoration: 'none', padding: '2px 8px' }}
                            >
                              <Globe style={{ width: 11, height: 11 }} />
                              官网
                              <ExternalLink style={{ width: 10, height: 10, opacity: 0.7 }} />
                            </a>
                          )}
                          {item.githubUrl && (
                            <a
                              href={item.githubUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn xs ghost"
                              style={{ textDecoration: 'none', padding: '2px 8px' }}
                            >
                              GitHub
                              <ExternalLink style={{ width: 10, height: 10, opacity: 0.7 }} />
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                    <div
                      className="mono muted"
                      style={{ fontSize: 11.5, flex: 'none', textAlign: 'right' }}
                    >
                      {formatDownloadSize(item.fileSize)}
                    </div>
                    <a
                      className="btn sm primary"
                      href={href}
                      download={item.fileName}
                      style={{ textDecoration: 'none', flex: 'none' }}
                    >
                      <Download className="ic" style={{ width: 13, height: 13 }} />
                      下载
                    </a>
                  </div>

                  {hasImages && (
                    <div
                      style={{
                        display: 'flex',
                        gap: 8,
                        flexWrap: 'wrap',
                        paddingTop: 8,
                        borderTop: '1px dashed var(--line)',
                      }}
                    >
                      {item.images!.map((img) => {
                        const imgUrl = httpCloudProvider.getDownloadImageUrl(img);
                        return (
                          <button
                            key={img.sha256}
                            type="button"
                            title="点击放大查看"
                            onClick={() => setLightboxUrl(imgUrl)}
                            style={{
                              width: 72,
                              height: 72,
                              padding: 0,
                              borderRadius: 8,
                              overflow: 'hidden',
                              border: '1px solid var(--line-2)',
                              background: 'var(--panel)',
                              cursor: 'zoom-in',
                              flex: 'none',
                            }}
                          >
                            <img
                              src={imgUrl}
                              alt={item.fileName}
                              style={{
                                width: '100%',
                                height: '100%',
                                objectFit: 'cover',
                                display: 'block',
                              }}
                            />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10000,
            background: 'rgba(0, 0, 0, 0.78)',
            display: 'grid',
            placeItems: 'center',
            padding: 24,
            cursor: 'zoom-out',
          }}
        >
          <img
            src={lightboxUrl}
            alt="放大预览"
            style={{
              maxWidth: '90vw',
              maxHeight: '86vh',
              borderRadius: 12,
              boxShadow: '0 20px 60px rgba(0, 0, 0, 0.55)',
              background: '#fff',
            }}
          />
        </div>
      )}
    </div>
  );
}

export function SlotEditorModal({
  open,
  slotIndex,
  slot,
  isConnected,
  board,
  timeText,
  onClose,
  onSaveSlot,
  onClearSlot,
  onPlayOnDevice,
}: {
  open: boolean;
  slotIndex: number;
  slot: MediaSlotItem | undefined;
  isConnected: boolean;
  board: BoardManifest;
  timeText: string;
  onClose: () => void;
  onSaveSlot: (idx: number, item: MediaSlotItem) => void;
  onClearSlot: (idx: number) => void;
  onPlayOnDevice: (slotIndex: number) => void;
}) {
  const [sourceMedia, setSourceMedia] = useState<DecodedSourceMedia | null>(null);
  const [sourceFile, setSourceFile] = useState<{
    fileName: string;
    mimeType: string;
    rawBytes: Uint8Array;
  } | null>(null);
  const [sourceName, setSourceName] = useState<string>(slot?.name ?? '');
  const [cropAspect, setCropAspect] = useState<MediaCropAspect>('full');
  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [fitMode, setFitMode] = useState<'contain' | 'cover'>('contain');
  const [rotateDeg, setRotateDeg] = useState<0 | 90 | 180 | 270>(0);
  const [dither, setDither] = useState<'none' | 'floyd'>('none');
  const [brightnessOffset, setBrightnessOffset] = useState(0);
  const [maxFrames, setMaxFrames] = useState(16);
  const [fps, setFps] = useState(slot?.fps && slot.fps > 0 ? slot.fps : 8);
  const [frameCursor, setFrameCursor] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragOriginRef = useRef<{
    clientX: number;
    clientY: number;
    panX: number;
    panY: number;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const savedSource = slot?.source;
    setSourceMedia(null);
    setSourceFile(
      savedSource
        ? {
            fileName: savedSource.fileName,
            mimeType: savedSource.mimeType,
            rawBytes: savedSource.rawBytes,
          }
        : null,
    );
    setSourceName(slot?.name ?? `槽位 #${String(slotIndex + 1).padStart(2, '0')}`);
    setCropAspect(savedSource?.params.cropAspect ?? 'full');
    setZoom(savedSource?.params.zoom ?? 1);
    setPanX(savedSource?.params.panX ?? 0);
    setPanY(savedSource?.params.panY ?? 0);
    setFitMode(savedSource?.params.fitMode ?? 'contain');
    setRotateDeg(savedSource?.params.rotateDeg ?? 0);
    setDither(savedSource?.params.dither ?? 'none');
    setBrightnessOffset(savedSource?.params.brightnessOffset ?? 0);
    setMaxFrames(savedSource?.params.maxFrames ?? 16);
    setFps(savedSource?.params.fps ?? (slot?.fps && slot.fps > 0 ? slot.fps : 8));
    setFrameCursor(0);
    setDragging(false);
    setErrMsg(null);

    if (savedSource) {
      void decodeImageOrGifBytes(
        savedSource.rawBytes,
        savedSource.mimeType,
        savedSource.fileName,
      )
        .then((decoded) => {
          if (!cancelled) setSourceMedia(decoded);
        })
        .catch(() => {
          if (!cancelled) setErrMsg('原始素材解码失败，可重新导入文件');
        });
    }
    return () => {
      cancelled = true;
    };
  }, [open, slotIndex, slot]);

  // 拖拽平移期间仅绘制实时预览帧，松手后立即执行 16 色量化以保证 60fps 流畅体验
  const quantized = useMemo(() => {
    if (!open || !sourceMedia || dragging) return null;
    try {
      return quantizeFramesToSgpkSlot(sourceMedia.frames, {
        slotIndex,
        fps,
        maxFrames: sourceMedia.isGif ? maxFrames : 1,
        cropAspect,
        zoom,
        panX,
        panY,
        fitMode,
        rotateDeg,
        dither,
        brightnessOffset,
      });
    } catch {
      return null;
    }
  }, [
    open,
    sourceMedia,
    dragging,
    slotIndex,
    fps,
    maxFrames,
    cropAspect,
    zoom,
    panX,
    panY,
    fitMode,
    rotateDeg,
    dither,
    brightnessOffset,
  ]);

  const lastQuantizedRef = useRef<ReturnType<typeof quantizeFramesToSgpkSlot> | null>(null);
  if (quantized) {
    lastQuantizedRef.current = quantized;
  } else if (!open || !sourceMedia) {
    lastQuantizedRef.current = null;
  }
  const activeQuantized = quantized ?? lastQuantizedRef.current;

  const previewUrls = activeQuantized?.previewUrls ?? slot?.previewUrls ?? [];
  const activeFps = activeQuantized ? activeQuantized.slot.fps : (slot?.fps ?? 0);
  const maxSelectableFrames = sourceMedia ? Math.min(32, Math.max(1, sourceMedia.frames.length)) : 1;
  const effectiveMaxFrames = Math.min(maxFrames, maxSelectableFrames);

  useEffect(() => {
    if (!open || !dragging || !sourceMedia || !liveCanvasRef.current) return;
    const ctx = liveCanvasRef.current.getContext('2d');
    if (!ctx) return;
    const sampled = sampleSourceFrames(
      sourceMedia.frames,
      sourceMedia.isGif ? effectiveMaxFrames : 1,
    );
    const frame = sampled[frameCursor % Math.max(1, sampled.length)] ?? sourceMedia.frames[0];
    if (!frame) return;
    drawCroppedFrameToSgpkCanvas(ctx, frame, {
      cropAspect,
      zoom,
      panX,
      panY,
      fitMode,
      rotateDeg,
      brightnessOffset,
    });
  }, [
    open,
    dragging,
    sourceMedia,
    effectiveMaxFrames,
    frameCursor,
    cropAspect,
    zoom,
    panX,
    panY,
    fitMode,
    rotateDeg,
    brightnessOffset,
  ]);

  useEffect(() => {
    if (!open || previewUrls.length <= 1 || dragging) return;
    const ms = Math.max(50, Math.round(1000 / Math.max(1, activeFps || 8)));
    const id = window.setInterval(() => {
      setFrameCursor((c) => (c + 1) % previewUrls.length);
    }, ms);
    return () => window.clearInterval(id);
  }, [open, previewUrls.length, activeFps, dragging]);

  if (!open) return null;

  const currentUrl = previewUrls[frameCursor % Math.max(1, previewUrls.length)];
  const cropVp = getCropViewportRect(cropAspect);
  const hasCropChanged = zoom !== 1 || panX !== 0 || panY !== 0;

  const handleLoadFile = async (file: File | undefined) => {
    if (!file) return;
    setErrMsg(null);
    try {
      const { decoded, rawBytes, mimeType } = await decodeImageOrGifFile(file, 120);
      setSourceMedia(decoded);
      setSourceFile({ fileName: file.name, mimeType, rawBytes });
      setSourceName(file.name.replace(/\.[^.]+$/, ''));
      setZoom(1);
      setPanX(0);
      setPanY(0);
      if (decoded.isGif) {
        setFps(decoded.naturalFps);
        setMaxFrames(Math.min(16, decoded.frames.length));
      } else {
        setMaxFrames(1);
      }
      setFrameCursor(0);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : '图片/GIF 解码失败');
    }
  };

  const handleSave = () => {
    if (activeQuantized) {
      onSaveSlot(slotIndex, {
        kind: 'sgpk',
        slotIndex,
        name: sourceName,
        fps: activeQuantized.slot.fps,
        paletteRgb565: activeQuantized.slot.paletteRgb565,
        frames: activeQuantized.slot.frames,
        previewUrls: activeQuantized.previewUrls,
        encodedBytes: activeQuantized.estimatedBytes,
        gif: activeQuantized.slot.frames.length > 1,
        source: sourceFile
          ? {
              fileName: sourceFile.fileName,
              mimeType: sourceFile.mimeType,
              rawBytes: sourceFile.rawBytes,
              params: {
                cropAspect,
                zoom,
                panX,
                panY,
                fitMode,
                rotateDeg,
                dither,
                brightnessOffset,
                maxFrames: sourceMedia?.isGif ? effectiveMaxFrames : 1,
                fps,
              },
            }
          : slot?.source,
      });
    }
    onClose();
  };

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
            <div className="eyebrow">Media Forge · SGPK v3 (125×91 16色 4bpp RLE)</div>
            <h3>
              图片 / GIF 编辑 · 槽位 #{String(slotIndex + 1).padStart(2, '0')}
              {previewUrls.length > 1 ? ` · GIF (${previewUrls.length} 帧)` : previewUrls.length === 1 ? ' · 静图' : ' · 空槽'}
            </h3>
          </div>
          {sourceFile && (
            <span className="chip" style={{ marginLeft: 'auto', fontSize: 11 }}>
              含原始工程素材
            </span>
          )}
          {(activeQuantized?.estimatedBytes ?? slot?.encodedBytes) && (
            <span
              className="chip mono"
              style={{ marginLeft: sourceFile ? 8 : 'auto' }}
            >
              ≈ {(((activeQuantized?.estimatedBytes ?? slot?.encodedBytes) ?? 0) / 1024).toFixed(1)} KB
            </span>
          )}
          <button
            className="btn icon"
            style={{
              marginLeft:
                sourceFile || (activeQuantized?.estimatedBytes ?? slot?.encodedBytes)
                  ? 8
                  : 'auto',
            }}
            onClick={onClose}
          >
            <X className="ic" />
          </button>
        </div>

        <div
          className="m-body"
          style={{ display: 'grid', gridTemplateColumns: '1fr 324px', gap: 20 }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {/* 1:1 16 色量化交互式裁剪画布预览 */}
            <div
              style={{
                height: 250,
                borderRadius: 14,
                background: '#050608',
                border: '1px solid var(--line)',
                display: 'grid',
                placeItems: 'center',
                position: 'relative',
                userSelect: 'none',
              }}
            >
              {currentUrl || sourceMedia ? (
                <div
                  style={{
                    position: 'relative',
                    width: SGPK_WIDTH * 2,
                    height: SGPK_HEIGHT * 2,
                    borderRadius: 8,
                    overflow: 'hidden',
                    border: '1px solid rgba(255,255,255,0.12)',
                    cursor: sourceMedia ? (dragging ? 'grabbing' : 'grab') : 'default',
                    touchAction: 'none',
                  }}
                  onPointerDown={(e) => {
                    if (!sourceMedia) return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    dragOriginRef.current = {
                      clientX: e.clientX,
                      clientY: e.clientY,
                      panX,
                      panY,
                    };
                    setDragging(true);
                  }}
                  onPointerMove={(e) => {
                    if (!dragging || !dragOriginRef.current) return;
                    const dx = e.clientX - dragOriginRef.current.clientX;
                    const dy = e.clientY - dragOriginRef.current.clientY;
                    const vpDispW = cropVp.w * 2;
                    const vpDispH = cropVp.h * 2;
                    const nextX = Math.max(-2, Math.min(2, dragOriginRef.current.panX + dx / vpDispW));
                    const nextY = Math.max(-2, Math.min(2, dragOriginRef.current.panY + dy / vpDispH));
                    setPanX(Number(nextX.toFixed(3)));
                    setPanY(Number(nextY.toFixed(3)));
                  }}
                  onPointerUp={(e) => {
                    if (!dragging) return;
                    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                      e.currentTarget.releasePointerCapture(e.pointerId);
                    }
                    dragOriginRef.current = null;
                    setDragging(false);
                  }}
                  onPointerCancel={() => {
                    dragOriginRef.current = null;
                    setDragging(false);
                  }}
                  onWheel={(e) => {
                    if (!sourceMedia) return;
                    e.preventDefault();
                    const step = e.deltaY < 0 ? 0.15 : -0.15;
                    setZoom((prev) => Number(Math.max(1, Math.min(4, prev + step)).toFixed(2)));
                  }}
                >
                  {dragging ? (
                    <canvas
                      ref={liveCanvasRef}
                      width={SGPK_WIDTH}
                      height={SGPK_HEIGHT}
                      style={{
                        width: SGPK_WIDTH * 2,
                        height: SGPK_HEIGHT * 2,
                        imageRendering: 'pixelated',
                        display: 'block',
                      }}
                    />
                  ) : (
                    currentUrl && (
                      <img
                        src={currentUrl}
                        alt={sourceName}
                        draggable={false}
                        style={{
                          width: SGPK_WIDTH * 2,
                          height: SGPK_HEIGHT * 2,
                          imageRendering: 'pixelated',
                          display: 'block',
                          pointerEvents: 'none',
                        }}
                      />
                    )
                  )}

                  {/* 裁剪框遮罩与辅助线 */}
                  {sourceMedia && cropAspect === 'square' && (
                    <>
                      <div
                        style={{
                          position: 'absolute',
                          left: 0,
                          top: 0,
                          width: cropVp.x * 2,
                          height: '100%',
                          background: 'rgba(0, 0, 0, 0.52)',
                          pointerEvents: 'none',
                        }}
                      />
                      <div
                        style={{
                          position: 'absolute',
                          right: 0,
                          top: 0,
                          width: (SGPK_WIDTH - cropVp.x - cropVp.w) * 2,
                          height: '100%',
                          background: 'rgba(0, 0, 0, 0.52)',
                          pointerEvents: 'none',
                        }}
                      />
                    </>
                  )}
                  {sourceMedia && (
                    <div
                      style={{
                        position: 'absolute',
                        left: cropVp.x * 2,
                        top: cropVp.y * 2,
                        width: cropVp.w * 2,
                        height: cropVp.h * 2,
                        border: '1.5px dashed rgba(255, 91, 28, 0.85)',
                        boxSizing: 'border-box',
                        pointerEvents: 'none',
                      }}
                    />
                  )}
                </div>
              ) : (
                <div className="muted" style={{ textAlign: 'center', fontSize: 13 }}>
                  拖入本地 PNG / JPG / GIF 开始制作 125×91 像素素材
                </div>
              )}
              {sourceMedia && (
                <span
                  className="muted"
                  style={{ position: 'absolute', bottom: 8, left: 12, fontSize: 10.5 }}
                >
                  拖拽选区移动 · 滚轮缩放
                </span>
              )}
              <span
                className="mono muted"
                style={{ position: 'absolute', bottom: 8, right: 12, fontSize: 10.5 }}
              >
                {cropAspect === 'square' ? '1:1 (91×91 居中)' : '125 × 91 px'} · 16 色 RGB565
              </span>
            </div>

            {/* 帧序列条 */}
            {previewUrls.length > 1 && (
              <div
                style={{
                  display: 'flex',
                  gap: 6,
                  overflowX: 'auto',
                  padding: '6px 8px',
                  borderRadius: 10,
                  background: 'var(--panel-2)',
                  border: '1px solid var(--line)',
                }}
              >
                {previewUrls.map((url, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setFrameCursor(idx)}
                    style={{
                      flex: 'none',
                      padding: 3,
                      borderRadius: 6,
                      border:
                        idx === frameCursor % previewUrls.length
                          ? '1.5px solid var(--accent)'
                          : '1px solid var(--line-2)',
                      background: '#08090c',
                    }}
                  >
                    <img
                      src={url}
                      alt={`帧 ${idx + 1}`}
                      style={{
                        width: 44,
                        height: 32,
                        imageRendering: 'pixelated',
                        display: 'block',
                      }}
                    />
                  </button>
                ))}
              </div>
            )}

            {/* 实机屏幕 1:1 联动预览 */}
            <div className="scr-frame bar">
              <ScreenPreview
                board={board}
                timeText={timeText}
                modeOverride="face"
                customFaceUrl={currentUrl}
              />
            </div>

            {errMsg && (
              <div style={{ color: 'var(--danger)', fontSize: 12 }}>{errMsg}</div>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {/* 导入本地图片 / GIF */}
            <div
              className="ufs2-drop"
              style={{ marginTop: 0, padding: 12, cursor: 'pointer' }}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void handleLoadFile(e.dataTransfer.files?.[0]);
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Upload style={{ width: 18, height: 18, color: 'var(--accent)', flex: 'none' }} />
                <div>
                  <div style={{ fontWeight: 700, fontSize: 12.5 }}>导入本地图片 / GIF</div>
                  <div className="muted" style={{ fontSize: 11 }}>
                    支持 PNG / JPG / WebP / GIF，自动量化为 16 色
                  </div>
                </div>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                style={{ display: 'none' }}
                onChange={(e) => {
                  void handleLoadFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>

            {/* 量化与画面微调参数 */}
            <div className="cfg" style={{ gap: 10 }}>
              <div className="cfg-row">
                <span className="lb">裁剪比例</span>
                <div className="seg full">
                  <button
                    className={cropAspect === 'full' ? 'active' : ''}
                    onClick={() => setCropAspect('full')}
                  >
                    完整尺寸
                  </button>
                  <button
                    className={cropAspect === 'square' ? 'active' : ''}
                    onClick={() => setCropAspect('square')}
                  >
                    1:1
                  </button>
                </div>
              </div>

              <div className="cfg-row">
                <label>缩放</label>
                <input
                  type="range"
                  min={100}
                  max={400}
                  step={5}
                  value={Math.round(zoom * 100)}
                  disabled={!sourceMedia}
                  onChange={(e) => setZoom(Number(e.target.value) / 100)}
                />
                <span className="val">{Math.round(zoom * 100)}%</span>
                {hasCropChanged && (
                  <button
                    type="button"
                    className="btn xs ghost"
                    style={{ height: 22, padding: '0 6px', fontSize: 10.5 }}
                    title="重置缩放与拖拽偏移"
                    onClick={() => {
                      setZoom(1);
                      setPanX(0);
                      setPanY(0);
                    }}
                  >
                    <RotateCcw style={{ width: 11, height: 11 }} />
                  </button>
                )}
              </div>

              <div className="cfg-row">
                <span className="lb">适配</span>
                <div className="seg full">
                  <button
                    className={fitMode === 'contain' ? 'active' : ''}
                    onClick={() => setFitMode('contain')}
                  >
                    完整留黑
                  </button>
                  <button
                    className={fitMode === 'cover' ? 'active' : ''}
                    onClick={() => setFitMode('cover')}
                  >
                    铺满裁剪
                  </button>
                </div>
              </div>

              <div className="cfg-row">
                <span className="lb">旋转</span>
                <div className="seg full">
                  {([0, 90, 180, 270] as const).map((deg) => (
                    <button
                      key={deg}
                      className={rotateDeg === deg ? 'active' : ''}
                      onClick={() => setRotateDeg(deg)}
                    >
                      {deg}°
                    </button>
                  ))}
                </div>
              </div>

              <div className="cfg-row">
                <span className="lb">抖动</span>
                <div className="seg full">
                  <button
                    className={dither === 'none' ? 'active' : ''}
                    onClick={() => setDither('none')}
                  >
                    无抖动（高压缩）
                  </button>
                  <button
                    className={dither === 'floyd' ? 'active' : ''}
                    onClick={() => setDither('floyd')}
                  >
                    Floyd-S
                  </button>
                </div>
              </div>

              <div className="cfg-row">
                <label>亮度</label>
                <input
                  type="range"
                  min={-40}
                  max={40}
                  value={brightnessOffset}
                  onChange={(e) => setBrightnessOffset(Number(e.target.value))}
                />
                <span className="val">
                  {brightnessOffset > 0 ? `+${brightnessOffset}` : brightnessOffset}
                </span>
              </div>

              {sourceMedia?.isGif && (
                <>
                  <div className="cfg-row">
                    <label title="通过均匀抽帧直接减少写入 Flash 的体积">最大帧数</label>
                    <input
                      type="range"
                      min={1}
                      max={maxSelectableFrames}
                      value={effectiveMaxFrames}
                      onChange={(e) => {
                        setMaxFrames(Number(e.target.value));
                        setFrameCursor(0);
                      }}
                    />
                    <span className="val mono">
                      {effectiveMaxFrames}/{sourceMedia.totalSourceFrames}
                    </span>
                  </div>
                  {effectiveMaxFrames > 1 && (
                    <div className="cfg-row">
                      <label title="控制动画播放速度，不影响 Flash 占用体积">播放帧率</label>
                      <input
                        type="range"
                        min={1}
                        max={20}
                        value={fps}
                        onChange={(e) => setFps(Number(e.target.value))}
                      />
                      <span className="val">{fps} fps</span>
                    </div>
                  )}
                </>
              )}

              {!sourceMedia && previewUrls.length > 1 && (
                <div className="muted" style={{ fontSize: 11, lineHeight: 1.45 }}>
                  当前为精简设备/社区资产（{previewUrls.length} 帧 · {activeFps} fps）。重新导入原图或原 GIF 后可裁剪选区与调节最大帧数。
                </div>
              )}
            </div>

            {isConnected && slot?.kind === 'sgpk' && (
              <button
                className="btn sm"
                onClick={() => onPlayOnDevice(slotIndex)}
                title="发送 0x43 FACE_PLAY 在实机上试播该已写入槽位"
              >
                <Zap style={{ width: 13, height: 13 }} />
                在实机上试播此槽位
              </button>
            )}

            <p className="muted" style={{ fontSize: 11.5, lineHeight: 1.55 }}>
              提示：点击「存入本机槽位」后，再点底栏「一键写入」即可自动增量同步已修改的媒体槽、字体与配置到设备。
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
            disabled={!activeQuantized && !slot}
            onClick={handleSave}
          >
            <Check className="ic" />
            存入本机槽位
          </button>
        </div>
      </div>
    </div>
  );
}

export function FontTunerModal({
  open,
  slotIndex,
  existingSlot,
  isConnected,
  board,
  config,
  timeText,
  onClose,
  onApplyLocal,
  onWriteToDevice,
  onClearSlot,
}: {
  open: boolean;
  slotIndex: number;
  existingSlot: FontSlotItem | undefined;
  isConnected: boolean;
  board: BoardManifest;
  config: AppearanceConfig;
  timeText: string;
  onClose: () => void;
  onApplyLocal: (slotIndex: number, item: FontSlotItem) => void;
  onWriteToDevice: (
    slotIndex: number,
    item: FontSlotItem,
    onProgress: (pct: number, msg: string) => void,
  ) => Promise<void>;
  onClearSlot: (slotIndex: number) => Promise<void>;
}) {
  const [selectedFf, setSelectedFf] = useState(existingSlot?.ff || "'Orbitron'");
  const [customName, setCustomName] = useState(existingSlot?.name || 'Orbitron');
  const [fontSize, setFontSize] = useState(existingSlot?.source?.params.fontSize ?? 74);
  const [scaleX, setScaleX] = useState(existingSlot?.source?.params.scaleX ?? 1.0);
  const [weight, setWeight] = useState(existingSlot?.source?.params.weight ?? 700);
  const [offsetY, setOffsetY] = useState(existingSlot?.source?.params.offsetY ?? 2);
  const [threshold, setThreshold] = useState(existingSlot?.source?.params.threshold ?? 115);
  const [rawFontFile, setRawFontFile] = useState<{
    fileName: string;
    rawBytes: Uint8Array;
  } | null>(
    existingSlot?.source?.rawBytes
      ? {
          fileName: existingSlot.source.fileName ?? `${existingSlot.name || 'font'}.ttf`,
          rawBytes: existingSlot.source.rawBytes,
        }
      : null,
  );
  const [dirty, setDirty] = useState(!existingSlot?.sfntBytes);
  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [busyPct, setBusyPct] = useState(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const savedSource = existingSlot?.source;
    setSelectedFf(savedSource?.params.fontFamily || existingSlot?.ff || "'Orbitron'");
    setCustomName(existingSlot?.name || 'Orbitron');
    setFontSize(savedSource?.params.fontSize ?? 74);
    setScaleX(savedSource?.params.scaleX ?? 1.0);
    setWeight(savedSource?.params.weight ?? 700);
    setOffsetY(savedSource?.params.offsetY ?? 2);
    setThreshold(savedSource?.params.threshold ?? 115);
    setRawFontFile(
      savedSource?.rawBytes
        ? {
            fileName: savedSource.fileName ?? `${existingSlot?.name || 'font'}.ttf`,
            rawBytes: savedSource.rawBytes,
          }
        : null,
    );
    setDirty(!existingSlot?.sfntBytes);
    setBusyMsg(null);
    setBusyPct(0);

    if (savedSource?.rawBytes) {
      void loadTtfFontBytes(
        savedSource.rawBytes,
        savedSource.fileName ?? `${existingSlot?.name || 'font'}.ttf`,
      )
        .then((loaded) => {
          if (!cancelled) {
            setSelectedFf(loaded.familyName);
          }
        })
        .catch(() => {
          // 忽略字体还原失败，保留已编码点阵
        });
    }
    return () => {
      cancelled = true;
    };
  }, [open, slotIndex, existingSlot]);

  const [rasterized, setRasterized] = useState<RasterizedSfntResult | null>(null);
  const rasterizedKeyRef = useRef<string>('');
  const currentParamsKey = `${selectedFf}|${fontSize}|${scaleX}|${weight}|${offsetY}|${threshold}|${dirty ? 1 : 0}`;

  useEffect(() => {
    if (!open) {
      setRasterized(null);
      rasterizedKeyRef.current = '';
      return;
    }
    if (!dirty && existingSlot?.sfntBytes && existingSlot.glyphUrls?.length === 10) {
      setRasterized({
        sfntBytes: existingSlot.sfntBytes,
        crc32c: existingSlot.crc32c ?? 0,
        glyphUrls: existingSlot.glyphUrls,
        previewStripUrl: existingSlot.previewStripUrl ?? '',
      });
      rasterizedKeyRef.current = currentParamsKey;
      return;
    }

    const delay = rasterizedKeyRef.current === '' ? 0 : 60;
    const timer = window.setTimeout(() => {
      try {
        const res = rasterizeFontToSfnt({
          fontFamily: selectedFf,
          fontSize,
          scaleX,
          weight,
          offsetY,
          threshold,
        });
        rasterizedKeyRef.current = currentParamsKey;
        setRasterized(res);
      } catch {
        setRasterized(null);
      }
    }, delay);

    return () => window.clearTimeout(timer);
  }, [
    open,
    dirty,
    existingSlot,
    selectedFf,
    fontSize,
    scaleX,
    weight,
    offsetY,
    threshold,
    currentParamsKey,
  ]);

  const DEFAULT_FONT_PARAMS = {
    fontSize: 74,
    scaleX: 1.0,
    weight: 700,
    offsetY: 2,
    threshold: 115,
  };

  const hasOriginalFont =
    Boolean(rawFontFile) ||
    Boolean(existingSlot?.source) ||
    !existingSlot?.sfntBytes ||
    dirty;

  const isDefaultParams =
    fontSize === DEFAULT_FONT_PARAMS.fontSize &&
    Math.round(scaleX * 100) === Math.round(DEFAULT_FONT_PARAMS.scaleX * 100) &&
    weight === DEFAULT_FONT_PARAMS.weight &&
    offsetY === DEFAULT_FONT_PARAMS.offsetY &&
    threshold === DEFAULT_FONT_PARAMS.threshold;

  const handleResetParams = () => {
    setFontSize(DEFAULT_FONT_PARAMS.fontSize);
    setScaleX(DEFAULT_FONT_PARAMS.scaleX);
    setWeight(DEFAULT_FONT_PARAMS.weight);
    setOffsetY(DEFAULT_FONT_PARAMS.offsetY);
    setThreshold(DEFAULT_FONT_PARAMS.threshold);
    setDirty(true);
  };

  if (!open) return null;

  const handleLoadTtf = async (file: File | undefined) => {
    if (!file) return;
    try {
      const loaded = await loadLocalTtfFont(file);
      setSelectedFf(loaded.familyName);
      setCustomName(loaded.displayName);
      setRawFontFile({ fileName: loaded.fileName, rawBytes: loaded.rawBytes });
      setDirty(true);
    } catch (err) {
      setBusyMsg(err instanceof Error ? err.message : '字体文件加载失败');
    }
  };

  const buildSlotItem = (): FontSlotItem | null => {
    let latest = rasterized;
    if (!latest || rasterizedKeyRef.current !== currentParamsKey) {
      try {
        latest = rasterizeFontToSfnt({
          fontFamily: selectedFf,
          fontSize,
          scaleX,
          weight,
          offsetY,
          threshold,
        });
      } catch {
        return null;
      }
    }
    return {
      builtin: false,
      name: customName,
      ff: selectedFf,
      sfntBytes: latest.sfntBytes,
      crc32c: latest.crc32c,
      previewStripUrl: latest.previewStripUrl,
      glyphUrls: latest.glyphUrls,
      source: {
        fileName: rawFontFile?.fileName,
        rawBytes: rawFontFile?.rawBytes,
        params: {
          fontFamily: selectedFf,
          fontSize,
          scaleX,
          weight,
          offsetY,
          threshold,
        },
      },
    };
  };

  const handleWriteDeviceClick = async () => {
    const item = buildSlotItem();
    if (!item) return;
    setBusyMsg('正在写入设备…');
    setBusyPct(2);
    try {
      await onWriteToDevice(slotIndex, item, (pct, msg) => {
        setBusyPct(pct);
        setBusyMsg(msg);
      });
      onClose();
    } catch (err) {
      setBusyMsg(err instanceof Error ? err.message : '写入设备失败');
    }
  };

  const handleClearClick = async () => {
    setBusyMsg('正在清空槽位…');
    try {
      await onClearSlot(slotIndex);
      onClose();
    } catch (err) {
      setBusyMsg(err instanceof Error ? err.message : '清空失败');
    }
  };

  return (
    <div
      className="modal-wrap"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busyMsg) onClose();
      }}
    >
      <div className="modal lg">
        <div className="m-head">
          <div>
            <div className="eyebrow">Font Forge · SFNT v2 (52×82 1bpp)</div>
            <h3>自定义字体槽 #{slotIndex - 1}</h3>
          </div>
          {rasterized && (
            <span className="chip mono" style={{ marginLeft: 'auto' }}>
              {SFNT_TOTAL_BYTES} B · CRC 0x
              {rasterized.crc32c.toString(16).toUpperCase().padStart(8, '0')}
            </span>
          )}
          <button
            className="btn icon"
            style={{ marginLeft: rasterized ? 8 : 'auto' }}
            onClick={onClose}
          >
            <X className="ic" />
          </button>
        </div>

        <div
          className="m-body"
          style={{ display: 'grid', gridTemplateColumns: '1fr 310px', gap: 20 }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* 1:1 1bpp 实际光栅化字形网格（0-9） */}
            <div
              style={{
                borderRadius: 14,
                background: '#050506',
                padding: 16,
                border: '1px solid var(--line)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: 11.5,
                }}
              >
                <span className="mono muted">
                  1:1 点阵预览（10 字形 × 52×82 1bpp MSB-first）
                </span>
                <span className="mono" style={{ color: 'var(--accent)' }}>
                  {!dirty && existingSlot?.sfntBytes ? '当前为设备/缓存点阵' : customName}
                </span>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(5, 1fr)',
                  gap: 8,
                }}
              >
                {(rasterized?.glyphUrls ?? []).map((url, d) => (
                  <div
                    key={d}
                    style={{
                      background: '#0d0f13',
                      border: '1px solid rgba(255,255,255,0.08)',
                      borderRadius: 8,
                      padding: '8px 6px 4px',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <img
                      src={url}
                      alt={`字形 ${d}`}
                      style={{
                        width: 44,
                        height: 70,
                        imageRendering: 'pixelated',
                        display: 'block',
                      }}
                    />
                    <span className="mono muted" style={{ fontSize: 10 }}>
                      {d}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* 设备外壳联动预览 */}
            <div className="scr-frame bar">
              <ScreenPreview
                board={board}
                timeText={timeText}
                config={config}
                override={{ sf: selectedFf }}
                customGlyphUrls={rasterized?.glyphUrls}
              />
            </div>

            {busyMsg && (
              <div className="flash-progress" style={{ marginTop: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <span>{busyMsg}</span>
                  {busyPct > 0 && <span className="mono">{busyPct}%</span>}
                </div>
                {busyPct > 0 && (
                  <div className="flash-bar">
                    <i style={{ width: `${busyPct}%` }} />
                  </div>
                )}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {/* 导入本地 TTF/OTF */}
            <div
              className="ufs2-drop"
              style={{ marginTop: 0, padding: 12, cursor: 'pointer' }}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void handleLoadTtf(e.dataTransfer.files?.[0]);
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Upload style={{ width: 18, height: 18, color: 'var(--accent)', flex: 'none' }} />
                <div>
                  <div style={{ fontWeight: 700, fontSize: 12.5 }}>导入本地 TTF / OTF 字体</div>
                  <div className="muted" style={{ fontSize: 11 }}>
                    拖拽或点击选择，浏览器离线生成 5,740 B 点阵
                  </div>
                </div>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".ttf,.otf,.woff,.woff2"
                style={{ display: 'none' }}
                onChange={(e) => {
                  void handleLoadTtf(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>

            {/* 快速预设字体 */}
            <div style={{ fontSize: 12, fontWeight: 700 }}>或快速选用内置预设</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              {FONT_CHOICES.map((f) => (
                <button
                  key={f.ff}
                  onClick={() => {
                    setSelectedFf(f.ff);
                    setCustomName(f.name);
                    setRawFontFile(null);
                    setDirty(true);
                  }}
                  style={{
                    padding: '6px 8px',
                    borderRadius: 9,
                    border:
                      f.ff === selectedFf
                        ? '1px solid var(--accent)'
                        : '1px solid var(--line-2)',
                    background:
                      f.ff === selectedFf ? 'var(--accent-soft)' : 'var(--panel-2)',
                    textAlign: 'left',
                  }}
                >
                  <div style={{ fontFamily: f.ff, fontSize: 16, fontWeight: 700 }}>0148</div>
                  <div className="muted" style={{ fontSize: 10.5 }}>
                    {f.name}
                  </div>
                </button>
              ))}
            </div>

            {/* 真实光栅化微调参数 */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 700 }}>光栅化微调参数</span>
              {hasOriginalFont && (
                <button
                  type="button"
                  className="btn xs ghost"
                  disabled={isDefaultParams}
                  onClick={handleResetParams}
                  title="恢复默认光栅化参数"
                >
                  <RotateCcw style={{ width: 11, height: 11 }} />
                  恢复默认参数
                </button>
              )}
            </div>
            {!hasOriginalFont && (
              <div className="muted" style={{ fontSize: 11, marginTop: -6 }}>
                当前为设备回读点阵，无原始字体文件，不支持参数微调；导入本地字体或选用内置预设后可调整
              </div>
            )}
            <div
              className="cfg"
              style={{
                gap: 8,
                opacity: hasOriginalFont ? 1 : 0.5,
                pointerEvents: hasOriginalFont ? 'auto' : 'none',
              }}
            >
              <div className="cfg-row">
                <label>字号</label>
                <input
                  type="range"
                  min={48}
                  max={96}
                  disabled={!hasOriginalFont}
                  value={fontSize}
                  onChange={(e) => {
                    setFontSize(Number(e.target.value));
                    setDirty(true);
                  }}
                />
                <span className="val">{fontSize}px</span>
              </div>
              <div className="cfg-row">
                <label>横向缩放</label>
                <input
                  type="range"
                  min={60}
                  max={130}
                  disabled={!hasOriginalFont}
                  value={Math.round(scaleX * 100)}
                  onChange={(e) => {
                    setScaleX(Number(e.target.value) / 100);
                    setDirty(true);
                  }}
                />
                <span className="val">{Math.round(scaleX * 100)}%</span>
              </div>
              <div className="cfg-row">
                <label>字重</label>
                <input
                  type="range"
                  min={400}
                  max={900}
                  step={100}
                  disabled={!hasOriginalFont}
                  value={weight}
                  onChange={(e) => {
                    setWeight(Number(e.target.value));
                    setDirty(true);
                  }}
                />
                <span className="val">{weight}</span>
              </div>
              <div className="cfg-row">
                <label>垂直偏移</label>
                <input
                  type="range"
                  min={-16}
                  max={16}
                  disabled={!hasOriginalFont}
                  value={offsetY}
                  onChange={(e) => {
                    setOffsetY(Number(e.target.value));
                    setDirty(true);
                  }}
                />
                <span className="val">{offsetY}px</span>
              </div>
              <div className="cfg-row">
                <label>二值阈值</label>
                <input
                  type="range"
                  min={30}
                  max={220}
                  disabled={!hasOriginalFont}
                  value={threshold}
                  onChange={(e) => {
                    setThreshold(Number(e.target.value));
                    setDirty(true);
                  }}
                />
                <span className="val">{threshold}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="m-foot">
          <button
            className="btn ghost danger"
            onClick={() => void handleClearClick()}
          >
            <Trash2 className="ic" />
            清空槽位
          </button>
          <span className="spacer" />
          <button
            className="btn"
            onClick={() => {
              const item = buildSlotItem();
              if (item) onApplyLocal(slotIndex, item);
              onClose();
            }}
          >
            <Check className="ic" />
            存入本机配置区
          </button>
          <button
            className="btn primary"
            disabled={!isConnected || !rasterized}
            title={isConnected ? '写入 5,740 B SFNT v2 到实机 Flash' : '请先连接设备串口'}
            onClick={() => void handleWriteDeviceClick()}
          >
            <Zap className="ic" />
            写入设备槽 #{slotIndex - 1}
          </button>
        </div>
      </div>
    </div>
  );
}

export interface PublishCommunityPayload {
  type: CommunityItemType;
  title: string;
  desc: string;
  boardScope: CommunityHardwareTag;
  appScope: string;
  fontSlotIdx: 2 | 3;
}

export function ShareModal({
  open,
  board,
  firmwareAppId,
  currentUser,
  config,
  fontSlots,
  mediaSlots,
  timeText,
  onClose,
  onDownloadLocal,
  onRequestLogin,
  onPublishCloud,
}: {
  open: boolean;
  board: BoardManifest;
  firmwareAppId?: string;
  currentUser: CloudUser | null;
  config: AppearanceConfig;
  fontSlots: FontSlotItem[];
  mediaSlots: MediaSlotItem[];
  timeText: string;
  onClose: () => void;
  onDownloadLocal: (title: string, desc: string) => void;
  onRequestLogin: () => void;
  onPublishCloud: (payload: PublishCommunityPayload) => Promise<void>;
}) {
  const [title, setTitle] = useState('橙色工位 · 我的配色');
  const [desc, setDesc] = useState('支持单独套用或自由混搭到任意槽位。');
  const [publishType, setPublishType] = useState<CommunityItemType>('theme');
  const [boardScope, setBoardScope] = useState<CommunityHardwareTag>(
    board.boardId === 'mini-169' ? 'mini-169' : 'bar-279',
  );
  const [appScope, setAppScope] = useState<string>('all');
  const [fontSlotIdx, setFontSlotIdx] = useState<2 | 3>(2);
  const [busy, setBusy] = useState(false);

  const hasFont0 = Boolean(fontSlots[2]?.sfntBytes);
  const hasFont1 = Boolean(fontSlots[3]?.sfntBytes);
  const sgpkCount = mediaSlots.filter((m) => m.kind === 'sgpk' && m.frames?.length).length;

  useEffect(() => {
    if (!open) return;
    setBoardScope(board.boardId === 'mini-169' ? 'mini-169' : 'bar-279');
    if (hasFont0) setFontSlotIdx(2);
    else if (hasFont1) setFontSlotIdx(3);
  }, [open, board.boardId, hasFont0, hasFont1]);

  if (!open) return null;
  const uiMeta = BoardRegistry.getUiMeta(board);

  const handlePublishClick = async () => {
    if (!currentUser) {
      onRequestLogin();
      return;
    }
    setBusy(true);
    try {
      await onPublishCloud({
        type: publishType,
        title: title.trim() || '我的 PeekBit 配置',
        desc: desc.trim(),
        boardScope,
        appScope,
        fontSlotIdx,
      });
      onClose();
    } finally {
      setBusy(false);
    }
  };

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
            <div className="eyebrow">Share & Backup · 解耦独立发布 / .pbtheme v1</div>
            <h3>发布到社区或导出本地配置</h3>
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
                发布类型（配置、字库、GIF 彼此解耦，可单独发布）
              </label>
              <div className="seg full">
                {(
                  [
                    ['theme', '纯主题配置'],
                    ['font', '仅字体'],
                    ['gif', '仅图片/GIF'],
                    ['pack', '完整打包'],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    className={publishType === k ? 'active' : ''}
                    onClick={() => setPublishType(k)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {publishType === 'font' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="muted" style={{ fontSize: 12 }}>选择字库槽：</span>
                <div className="seg">
                  <button
                    type="button"
                    disabled={!hasFont0}
                    className={fontSlotIdx === 2 ? 'active' : ''}
                    onClick={() => setFontSlotIdx(2)}
                  >
                    自定义槽 1 {hasFont0 ? `(${fontSlots[2]?.name || '已就绪'})` : '(空)'}
                  </button>
                  <button
                    type="button"
                    disabled={!hasFont1}
                    className={fontSlotIdx === 3 ? 'active' : ''}
                    onClick={() => setFontSlotIdx(3)}
                  >
                    自定义槽 2 {hasFont1 ? `(${fontSlots[3]?.name || '已就绪'})` : '(空)'}
                  </button>
                </div>
              </div>
            )}

            {publishType === 'gif' && (
              <div className="muted" style={{ fontSize: 12 }}>
                将打包当前工作台中的 {sgpkCount} 个已量化 SGPK v3 媒体槽位上传。
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-2)' }}>
                标题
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

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <label style={{ fontSize: 11.5, color: 'var(--text-2)' }}>适配硬件</label>
                <select
                  value={boardScope}
                  onChange={(e) => setBoardScope(e.target.value as CommunityHardwareTag)}
                >
                  <option value={board.boardId}>{uiMeta.shortName}</option>
                  <option value="both">双硬件通用</option>
                </select>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <label style={{ fontSize: 11.5, color: 'var(--text-2)' }}>适配固件形态</label>
                <select value={appScope} onChange={(e) => setAppScope(e.target.value)}>
                  <option value="all">全部固件通用</option>
                  {firmwareAppId && <option value={firmwareAppId}>{firmwareAppId}</option>}
                </select>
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
                上传即公开展示 · 无需截图
              </div>
              卡片由前端根据参数实时绘制预览；社区兼容资源可整包拉取或单项增量写入。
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
            {currentUser ? `当前署名：${currentUser.username}` : '发布前需登录用户名'}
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
            导出 .pbtheme
          </button>
          <button
            className="btn primary"
            disabled={busy}
            onClick={() => void handlePublishClick()}
          >
            <Upload className="ic" />
            {busy ? '上传中…' : currentUser ? '立即发布到社区' : '登录后发布'}
          </button>
        </div>
      </div>
    </div>
  );
}
