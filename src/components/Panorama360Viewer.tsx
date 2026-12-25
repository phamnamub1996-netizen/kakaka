import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Compass,
  Maximize2,
  MoveHorizontal,
  Pause,
  Play,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export interface PanoramaProjectOverlay {
  brand: string;
  location: string;
  scaleText: string;
  name: string;
  profitRate: string;
  durationText: string;
  minInvestmentText: string;
}

interface Panorama360ViewerProps {
  src: string;
  alt: string;
  overlay?: PanoramaProjectOverlay;
}

interface PanoRenderCanvasProps {
  src: string;
  alt: string;
  yaw: number;
  pitch: number;
  zoom: number;
  isDragging: boolean;
  onDragDelta: (dx: number, dy: number) => void;
  onDragStateChange: (dragging: boolean) => void;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function PanoRenderCanvas({
  src,
  alt,
  yaw,
  pitch,
  zoom,
  isDragging,
  onDragDelta,
  onDragStateChange,
}: PanoRenderCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stripCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isWidePanoRef = useRef(false);
  const [loaded, setLoaded] = useState(false);

  const dragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });

  // Tạo dải toàn cảnh 360° liền mạch (ảnh gốc + bản phản chiếu mượt tại hai biên)
  useEffect(() => {
    let cancelled = false;
    setLoaded(false);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled || !img.naturalWidth || !img.naturalHeight) return;
      const aspect = img.naturalWidth / img.naturalHeight;
      isWidePanoRef.current = aspect >= 1.8;

      const targetH = Math.min(1200, Math.max(720, img.naturalHeight));
      const singleW = Math.round(targetH * aspect);
      const strip = document.createElement('canvas');
      strip.width = singleW * 2;
      strip.height = targetH;

      const sctx = strip.getContext('2d');
      if (sctx) {
        sctx.drawImage(img, 0, 0, singleW, targetH);
        sctx.save();
        sctx.translate(singleW * 2, 0);
        sctx.scale(-1, 1);
        sctx.drawImage(img, 0, 0, singleW, targetH);
        sctx.restore();
      }
      stripCanvasRef.current = strip;
      setLoaded(true);
    };
    img.onerror = () => {
      if (!cancelled) setLoaded(false);
    };
    img.src = src;

    return () => {
      cancelled = true;
    };
  }, [src]);

  // Kết xuất phép chiếu hình trụ 360° lên khung hình chuẩn 16:9
  const drawFrame = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    const strip = stripCanvasRef.current;
    if (!canvas || !container || !strip || !loaded) return;

    const rect = container.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sw = strip.width;
    const sh = strip.height;
    // Tự động tối ưu góc nhìn cho ảnh panorama góc rộng (2:1) vs ảnh thường
    const baseFov = isWidePanoRef.current ? 0.36 : 0.34;
    const fovRatio = baseFov / zoom;
    const sliceCount = Math.min(108, Math.max(56, Math.round(rect.width / 7)));
    const destSliceW = targetW / sliceCount;

    const normYaw = ((yaw % 360) + 360) % 360;
    const centerFrac = normYaw / 360;
    const viewSpanFrac = fovRatio;

    const baseVisibleH = isWidePanoRef.current ? 0.88 : 0.78;
    const visibleHFrac = Math.min(0.95, baseVisibleH / zoom);
    const pitchFrac = ((pitch + 16) / 32) * (1 - visibleHFrac);
    const syBase = Math.max(0, Math.min(sh * (1 - visibleHFrac), pitchFrac * sh));
    const syHeight = sh * visibleHFrac;

    ctx.clearRect(0, 0, targetW, targetH);

    const barrelFactor = isWidePanoRef.current ? 0.038 : 0.05;

    for (let i = 0; i < sliceCount; i++) {
      const u = i / sliceCount;
      const normU = u * 2 - 1;
      const barrelStretch = 1 + barrelFactor * normU * normU;
      const srcFrac = (centerFrac + (u - 0.5) * viewSpanFrac + 1) % 1;
      const sx = srcFrac * sw;
      const sliceSrcW = Math.max(1, (viewSpanFrac / sliceCount) * sw);

      const drawH = targetH * barrelStretch;
      const drawY = (targetH - drawH) / 2;
      const dx = i * destSliceW;

      if (sx + sliceSrcW <= sw) {
        ctx.drawImage(strip, sx, syBase, sliceSrcW, syHeight, dx, drawY, destSliceW + 1, drawH);
      } else {
        const firstPart = sw - sx;
        const firstRatio = firstPart / sliceSrcW;
        ctx.drawImage(
          strip,
          sx,
          syBase,
          firstPart,
          syHeight,
          dx,
          drawY,
          (destSliceW + 1) * firstRatio,
          drawH,
        );
        ctx.drawImage(
          strip,
          0,
          syBase,
          sliceSrcW - firstPart,
          syHeight,
          dx + destSliceW * firstRatio,
          drawY,
          (destSliceW + 1) * (1 - firstRatio) + 1,
          drawH,
        );
      }
    }
  }, [loaded, yaw, pitch, zoom]);

  useEffect(() => {
    drawFrame();
  }, [drawFrame]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;
    const observer = new ResizeObserver(() => drawFrame());
    observer.observe(el);
    return () => observer.disconnect();
  }, [drawFrame]);

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label={`Ảnh dự án 360 độ: ${alt}`}
      onPointerDown={(e) => {
        dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
        onDragStateChange(true);
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!dragRef.current.active) return;
        const dx = e.clientX - dragRef.current.lastX;
        const dy = e.clientY - dragRef.current.lastY;
        dragRef.current.lastX = e.clientX;
        dragRef.current.lastY = e.clientY;
        onDragDelta(dx, dy);
      }}
      onPointerUp={(e) => {
        if (dragRef.current.active) {
          dragRef.current.active = false;
          onDragStateChange(false);
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }
      }}
      onPointerCancel={() => {
        dragRef.current.active = false;
        onDragStateChange(false);
      }}
      className={`relative aspect-video w-full touch-none overflow-hidden bg-[#083a56] select-none ${
        isDragging ? 'cursor-grabbing' : 'cursor-grab'
      }`}
    >
      {!loaded && (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          className="absolute inset-0 size-full object-cover opacity-85"
        />
      )}
      <canvas ref={canvasRef} className="block size-full" />
    </div>
  );
}

function ProjectHudOverlay({ overlay }: { overlay: PanoramaProjectOverlay }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-[#062a40]/95 via-[#083a56]/72 via-62% to-transparent px-3 pt-10 pb-2.5 text-white sm:px-5 sm:pt-16 sm:pb-4">
      <p className="truncate text-[10px] font-medium tracking-wide text-[#7ef0f2] drop-shadow-xs sm:text-[12px]">
        <span>{overlay.brand}</span>
        <span aria-hidden="true" className="mx-1.5 opacity-60">·</span>
        <span>{overlay.location}</span>
        <span aria-hidden="true" className="mx-1.5 opacity-60">·</span>
        <span>{overlay.scaleText}</span>
      </p>

      <h2 className="mt-0.5 line-clamp-2 font-display text-[13.5px] leading-snug font-extrabold tracking-[-0.015em] text-balance text-white drop-shadow-xs sm:mt-1 sm:text-[19px]">
        {overlay.name}
      </h2>

      <dl className="mt-1.5 grid grid-cols-3 divide-x divide-white/20 border-t border-white/15 pt-1.5 tabular-nums sm:mt-3 sm:pt-2.5">
        <div className="pr-2">
          <dt className="text-[9.5px] font-medium text-white/75 sm:text-[11px]">Lợi nhuận kỳ</dt>
          <dd className="text-[13.5px] leading-tight font-bold text-[#6df0f2] sm:mt-0.5 sm:text-[18px]">
            {overlay.profitRate}
          </dd>
        </div>
        <div className="px-2.5 sm:px-3.5">
          <dt className="text-[9.5px] font-medium text-white/75 sm:text-[11px]">Kỳ hạn</dt>
          <dd className="text-[13.5px] leading-tight font-bold text-white sm:mt-0.5 sm:text-[18px]">
            {overlay.durationText}
          </dd>
        </div>
        <div className="pl-2.5 sm:pl-3.5">
          <dt className="text-[9.5px] font-medium text-white/75 sm:text-[11px]">Tối thiểu</dt>
          <dd className="truncate text-[12px] leading-tight font-bold text-white sm:mt-0.5 sm:text-[15.5px]">
            {overlay.minInvestmentText} đ
          </dd>
        </div>
      </dl>
    </div>
  );
}

/** Khung xem ảnh dự án 360° tinh giản chuẩn khung hình 16:9, hỗ trợ hiển thị thông tin trực tiếp trên ảnh. */
export default function Panorama360Viewer({ src, alt, overlay }: Panorama360ViewerProps) {
  // Khởi điểm yaw = 90° đặt chính giữa ảnh gốc vào chính diện khung hình
  const [yaw, setYaw] = useState(90);
  const [pitch, setPitch] = useState(0);
  const [zoom, setZoom] = useState(1.04);
  const [autoRotate, setAutoRotate] = useState(() => !prefersReducedMotion());
  const [isDragging, setIsDragging] = useState(false);
  const [interacted, setInteracted] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  const velocityRef = useRef(0);

  // Khi đổi sang dự án khác, đưa góc nhìn về chính diện mượt mà
  useEffect(() => {
    velocityRef.current = 0;
    setYaw(90);
    setPitch(0);
    setZoom(1.04);
    setInteracted(false);
  }, [src]);

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (!isDragging) {
        if (Math.abs(velocityRef.current) > 0.04) {
          setYaw((prev) => (prev + velocityRef.current * dt * 60 + 360) % 360);
          velocityRef.current *= 0.92;
        } else if (autoRotate) {
          setYaw((prev) => (prev + dt * 7.5) % 360);
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [autoRotate, isDragging]);

  const handleDragDelta = (dx: number, dy: number) => {
    setInteracted(true);
    const deltaYaw = -dx * 0.22;
    velocityRef.current = deltaYaw;
    setYaw((prev) => (prev + deltaYaw + 360) % 360);
    setPitch((prev) => Math.max(-16, Math.min(16, prev - dy * 0.12)));
  };

  const handleReset = () => {
    velocityRef.current = 0;
    setYaw(90);
    setPitch(0);
    setZoom(1.04);
    setAutoRotate(!prefersReducedMotion());
  };

  const displayAngle = Math.round(((yaw % 360) + 360) % 360);
  const controlsTop = Boolean(overlay);

  return (
    <>
      <div className="relative aspect-video w-full overflow-hidden bg-[#083a56]">
        <PanoRenderCanvas
          src={src}
          alt={alt}
          yaw={yaw}
          pitch={pitch}
          zoom={zoom}
          isDragging={isDragging}
          onDragDelta={handleDragDelta}
          onDragStateChange={setIsDragging}
        />

        {/* Phủ đỉnh nhẹ khi đưa cụm nút điều khiển lên trên để đảm bảo tương phản rõ nét */}
        {controlsTop ? (
          <div className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-linear-to-b from-[#062a40]/48 to-transparent" />
        ) : (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-linear-to-t from-[#062a40]/50 to-transparent" />
        )}

        {/* Chỉ báo 360° gọn gàng, thanh lịch */}
        <div
          className={`pointer-events-none absolute flex items-center gap-2 text-[11px] font-medium text-white drop-shadow-xs tabular-nums sm:text-[11.5px] ${
            controlsTop ? 'top-2.5 left-2.5 sm:top-3.5 sm:left-4' : 'bottom-3 left-3'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#083a56]/80 px-2 py-1 text-[#7ef0f2] backdrop-blur-sm sm:px-2.5">
            <Compass
              size={12}
              strokeWidth={2}
              style={{ transform: `rotate(${displayAngle}deg)` }}
            />
            <span>360°</span>
            <span className="opacity-70">·</span>
            <span>{displayAngle}°</span>
          </span>

          {!interacted && (
            <span className="hidden items-center gap-1 text-[11px] text-white/90 sm:inline-flex">
              <MoveHorizontal size={13} />
              <span>Kéo xoay</span>
            </span>
          )}
        </div>

        {/* Cụm nút điều khiển 360° tinh giản */}
        <div
          className={`absolute flex items-center gap-1 sm:gap-1.5 ${
            controlsTop ? 'top-2.5 right-2.5 sm:top-3.5 sm:right-4' : 'right-3 bottom-3'
          }`}
        >
          <button
            type="button"
            aria-label={autoRotate ? 'Tạm dừng xoay 360 độ' : 'Tự động xoay 360 độ'}
            onClick={() => setAutoRotate((v) => !v)}
            className="grid size-7 place-items-center rounded-lg bg-[#083a56]/80 text-white backdrop-blur-sm transition hover:bg-[#077d8e] active:scale-95 sm:size-8"
          >
            {autoRotate ? <Pause size={13} strokeWidth={2.2} /> : <Play size={13} strokeWidth={2.2} />}
          </button>
          <button
            type="button"
            aria-label="Thu nhỏ góc nhìn"
            onClick={() => setZoom((z) => Math.max(1.0, Number((z - 0.14).toFixed(2))))}
            className="hidden size-8 place-items-center rounded-lg bg-[#083a56]/80 text-white backdrop-blur-sm transition hover:bg-[#077d8e] active:scale-95 sm:grid"
          >
            <ZoomOut size={13} strokeWidth={2.2} />
          </button>
          <button
            type="button"
            aria-label="Phóng to góc nhìn"
            onClick={() => setZoom((z) => Math.min(1.75, Number((z + 0.14).toFixed(2))))}
            className="hidden size-8 place-items-center rounded-lg bg-[#083a56]/80 text-white backdrop-blur-sm transition hover:bg-[#077d8e] active:scale-95 sm:grid"
          >
            <ZoomIn size={13} strokeWidth={2.2} />
          </button>
          <button
            type="button"
            aria-label="Đặt lại góc nhìn 360 độ"
            onClick={handleReset}
            className="grid size-7 place-items-center rounded-lg bg-[#083a56]/80 text-white backdrop-blur-sm transition hover:bg-[#077d8e] active:scale-95 sm:size-8"
          >
            <RotateCcw size={13} strokeWidth={2.2} />
          </button>
          <button
            type="button"
            aria-label="Mở ảnh 360 độ toàn màn hình"
            onClick={() => setFullscreen(true)}
            className="grid size-7 place-items-center rounded-lg bg-[#083a56]/80 text-white backdrop-blur-sm transition hover:bg-[#077d8e] active:scale-95 sm:size-8"
          >
            <Maximize2 size={13} strokeWidth={2.2} />
          </button>
        </div>

        {/* Lớp thông tin dự án & chỉ số cốt lõi chạy trực tiếp trên ảnh 360° */}
        {overlay && <ProjectHudOverlay overlay={overlay} />}
      </div>

      {/* Hộp thoại toàn màn hình 360° (tỷ lệ 16:9) */}
      {fullscreen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Khám phá 360 độ: ${alt}`}
          className="fixed inset-0 z-80 flex flex-col justify-center bg-[#062436]/95 p-3 sm:p-6"
          onClick={() => setFullscreen(false)}
        >
          <div className="mx-auto w-full max-w-5xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between gap-3 text-white">
              <p className="truncate text-[14px] font-medium">
                {alt}{' '}
                <span className="text-[#7ef0f2] tabular-nums">· 360° ({displayAngle}°)</span>
              </p>
              <button
                type="button"
                aria-label="Đóng chế độ 360 độ toàn màn hình"
                onClick={() => setFullscreen(false)}
                className="grid size-10 shrink-0 place-items-center rounded-full bg-white/12 text-white transition hover:bg-white/22"
              >
                <X size={18} />
              </button>
            </div>
            <div className="relative overflow-hidden rounded-2xl ring-1 ring-white/15">
              <PanoRenderCanvas
                src={src}
                alt={alt}
                yaw={yaw}
                pitch={pitch}
                zoom={zoom}
                isDragging={isDragging}
                onDragDelta={handleDragDelta}
                onDragStateChange={setIsDragging}
              />
              {overlay && <ProjectHudOverlay overlay={overlay} />}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
