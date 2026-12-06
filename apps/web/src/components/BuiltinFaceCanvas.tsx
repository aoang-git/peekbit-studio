import { useEffect, useRef } from 'react';
import { drawBuiltinVisual, subscribeFaceTicker } from '@/lib/builtinFaceRenderer';

interface BuiltinFaceCanvasProps {
  kind: 'builtin-face' | 'builtin-icon';
  faceKey: string;
  width?: number;
  height?: number;
  className?: string;
}

/**
 * 视口内同时播放的轻量 Canvas 表情/图标组件（24 FPS 共享时钟 + IntersectionObserver 视口裁剪）
 */
export function BuiltinFaceCanvas({
  kind,
  faceKey,
  width = 88,
  height = 64,
  className = '',
}: BuiltinFaceCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.max(1, Math.round(width * dpr));
    const ph = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }

    const renderFrame = (t: number) => {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawBuiltinVisual(ctx, width, height, kind, faceKey, t);
      ctx.restore();
    };

    renderFrame(0.6);

    let unsubscribe: (() => void) | null = null;
    const start = () => {
      if (!unsubscribe) {
        unsubscribe = subscribeFaceTicker(renderFrame);
      }
    };
    const stop = () => {
      if (unsubscribe) {
        unsubscribe();
        unsubscribe = null;
      }
    };

    if (typeof IntersectionObserver !== 'undefined') {
      const io = new IntersectionObserver(
        (entries) => {
          const visible = entries.some((e) => e.isIntersecting);
          if (visible) start();
          else stop();
        },
        { rootMargin: '40px' },
      );
      io.observe(canvas);
      return () => {
        io.disconnect();
        stop();
      };
    }

    start();
    return () => {
      stop();
    };
  }, [kind, faceKey, width, height]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width, height, display: 'block', borderRadius: 6, background: '#090b10' }}
      className={className}
    />
  );
}
