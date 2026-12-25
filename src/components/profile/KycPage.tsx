import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Camera,
  Check,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { compressCanvasImage, compressProjectImage } from '../../lib/imageCompress';
import type { KycState } from '../../types';
import SubPage from './SubPage';

type Side = 'front' | 'back';

interface KycPageProps {
  kyc: KycState;
  onSubmit: (images: { frontImage: string; backImage: string }) => void;
  onReset: () => void;
  onNotify: (text: string) => void;
  onBack: () => void;
}

export default function KycPage({
  kyc,
  onSubmit,
  onReset,
  onNotify,
  onBack,
}: KycPageProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraSectionRef = useRef<HTMLElement>(null);

  const [frontImage, setFrontImage] = useState<string | null>(kyc.frontImage);
  const [backImage, setBackImage] = useState<string | null>(kyc.backImage);
  const [activeSide, setActiveSide] = useState<Side>('front');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState('');
  const [cameraReady, setCameraReady] = useState(false);
  const [processingImage, setProcessingImage] = useState(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraStream(null);
    setCameraReady(false);
    setCameraOpen(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  // Gắn luồng camera sau khi phần tử <video> chắc chắn đã được render.
  useEffect(() => {
    const video = videoRef.current;
    if (!cameraOpen || !cameraStream || !video) return;
    if (video.srcObject !== cameraStream) {
      video.srcObject = cameraStream;
    }
    const markReady = () => {
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        setCameraReady(true);
      }
    };
    markReady();
    video.play().then(markReady).catch(() => {
      setCameraError(
        'Trình duyệt chưa tự phát luồng camera. Vui lòng chạm "Chọn ảnh" để chụp bằng camera mặc định.',
      );
    });
  }, [cameraOpen, cameraStream]);

  // Cuộn khung camera vào tầm nhìn khi người dùng mở từ thẻ Mặt sau.
  useEffect(() => {
    if (cameraOpen) {
      cameraSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [cameraOpen]);

  const startCamera = async (side: Side) => {
    setActiveSide(side);
    setCameraError('');
    setCameraReady(false);

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Trình duyệt hoặc thiết bị hiện tại không hỗ trợ truy cập camera. Bạn có thể chọn ảnh từ thiết bị.',
      );
      return;
    }

    stopCamera();
    setCameraOpen(true);
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch {
        // Thử lại cấu hình cơ bản nếu thiết bị không chấp nhận ràng buộc độ phân giải / facingMode.
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      streamRef.current = stream;
      setCameraStream(stream);
    } catch {
      stopCamera();
      setCameraError(
        'Không thể mở camera (chưa cấp quyền hoặc không tìm thấy camera). Vui lòng bấm "Chọn ảnh" để tải ảnh CCCD.',
      );
    }
  };

  const assignImage = (side: Side, url: string) => {
    if (side === 'front') {
      if (frontImage?.startsWith('blob:') && frontImage !== kyc.frontImage) {
        URL.revokeObjectURL(frontImage);
      }
      setFrontImage(url);
      if (!backImage) setActiveSide('back');
    } else {
      if (backImage?.startsWith('blob:') && backImage !== kyc.backImage) {
        URL.revokeObjectURL(backImage);
      }
      setBackImage(url);
    }
  };

  const captureFromCamera = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('Camera đang khởi động hình ảnh. Vui lòng đợi 1 giây rồi bấm Chụp ảnh lại.');
      return;
    }

    // Cắt ảnh đúng tỷ lệ thẻ CCCD (1.586:1) nằm chính giữa khung camera.
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const cardRatio = 1.586;
    let cropW = vw * 0.88;
    let cropH = cropW / cardRatio;
    if (cropH > vh * 0.82) {
      cropH = vh * 0.82;
      cropW = cropH * cardRatio;
    }
    const sx = (vw - cropW) / 2;
    const sy = (vh - cropH) / 2;

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(cropW));
    canvas.height = Math.max(1, Math.round(cropH));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setCameraError('Không thể xử lý khung hình camera. Vui lòng dùng nút Chọn ảnh.');
      return;
    }

    try {
      ctx.drawImage(video, sx, sy, cropW, cropH, 0, 0, canvas.width, canvas.height);
    } catch {
      setCameraError('Không thể chụp từ luồng video này. Vui lòng dùng nút Chọn ảnh.');
      return;
    }

    const capturedSide = activeSide;
    try {
      const compressedUrl = compressCanvasImage(canvas, {
        maxWidth: 1080,
        maxHeight: 720,
        maxChars: 200_000,
      });
      assignImage(capturedSide, compressedUrl);
      setCameraError('');
      stopCamera();
      onNotify(
        capturedSide === 'front'
          ? 'Đã chụp & nén mặt trước CCCD'
          : 'Đã chụp & nén mặt sau CCCD',
      );
    } catch {
      setCameraError('Không thể lưu ảnh vừa chụp. Vui lòng dùng nút Chọn ảnh.');
    }
  };

  const handleFilePicked = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setProcessingImage(true);
    try {
      const compressed = await compressProjectImage(file, {
        maxWidth: 1080,
        maxHeight: 720,
        maxChars: 200_000,
      });
      assignImage(activeSide, compressed.dataUrl);
      setCameraError('');
      stopCamera();
      onNotify(
        activeSide === 'front'
          ? `Đã tải mặt trước CCCD (${compressed.compressedSizeKb} KB)`
          : `Đã tải mặt sau CCCD (${compressed.compressedSizeKb} KB)`,
      );
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? err.message
          : 'Không thể xử lý tệp ảnh CCCD. Vui lòng chọn ảnh khác.',
      );
    } finally {
      setProcessingImage(false);
    }
  };

  const handleSubmit = () => {
    if (!frontImage || !backImage) {
      setCameraError('Vui lòng chụp hoặc tải đủ cả 2 mặt CCCD trước khi gửi duyệt.');
      return;
    }
    if (frontImage.startsWith('blob:') || backImage.startsWith('blob:')) {
      setCameraError('Ảnh tạm chưa được nén đúng chuẩn. Vui lòng chụp hoặc chọn lại ảnh.');
      return;
    }
    stopCamera();
    onSubmit({ frontImage, backImage });
    onNotify('Đã gửi hồ sơ CCCD chờ Quản trị viên xét duyệt');
    onBack();
  };

  // Trạng thái đã gửi (xét duyệt chạy ngầm, không hiển thị đếm giây)
  if (kyc.status === 'pending' && kyc.submittedAt) {
    return (
      <SubPage title="Định danh CCCD" onBack={onBack}>
        <div className="flex shrink-0 flex-col gap-4 pb-4">
          <section className="flex flex-col items-center rounded-2xl bg-white p-6 text-center shadow-sm">
            <span className="grid size-14 place-items-center rounded-full bg-mint text-brand">
              <ShieldCheck size={28} strokeWidth={1.85} aria-hidden="true" />
            </span>
            <h2 className="mt-3.5 text-[17px] font-semibold text-ink">
              Đang chờ Quản trị viên xét duyệt
            </h2>
            <p className="mt-1.5 max-w-[280px] text-[13.5px] leading-relaxed text-muted">
              Ảnh CCCD 2 mặt đã được nén và gửi bảo mật. Quản trị viên VinClub sẽ kiểm tra và phê duyệt hồ sơ của bạn trong thời gian sớm nhất.
            </p>
          </section>

          <section className="rounded-2xl bg-white p-4 shadow-sm">
            <h3 className="text-[14px] font-semibold text-ink">Hồ sơ đã gửi</h3>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <figure>
                <div className="aspect-[1.586/1] overflow-hidden rounded-xl bg-canvas ring-1 ring-brand/15">
                  {kyc.frontImage && (
                    <img src={kyc.frontImage} alt="Mặt trước CCCD" className="size-full object-cover" />
                  )}
                </div>
                <figcaption className="mt-1.5 text-center text-[12px] text-muted">
                  Mặt trước
                </figcaption>
              </figure>
              <figure>
                <div className="aspect-[1.586/1] overflow-hidden rounded-xl bg-canvas ring-1 ring-brand/15">
                  {kyc.backImage && (
                    <img src={kyc.backImage} alt="Mặt sau CCCD" className="size-full object-cover" />
                  )}
                </div>
                <figcaption className="mt-1.5 text-center text-[12px] text-muted">
                  Mặt sau
                </figcaption>
              </figure>
            </div>
          </section>

          <button
            type="button"
            onClick={onBack}
            className="h-12 w-full rounded-full bg-brand text-[14px] font-semibold text-white transition active:scale-[0.98]"
          >
            Quay lại Thông tin cá nhân
          </button>
        </div>
      </SubPage>
    );
  }

  // Trạng thái Đã xác thực (tích xanh)
  if (kyc.status === 'verified') {
    const approvedTime = kyc.approvedAt
      ? new Date(kyc.approvedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
      : '';

    return (
      <SubPage title="Định danh CCCD" onBack={onBack}>
        <div className="flex shrink-0 flex-col gap-4 pb-4">
          <section className="flex flex-col items-center rounded-2xl bg-white p-6 text-center shadow-sm">
            <BadgeCheck
              size={64}
              strokeWidth={1.6}
              className="fill-emerald-600 text-white drop-shadow-sm"
              aria-hidden="true"
            />
            <h2 className="mt-3 text-[19px] font-semibold text-ink">
              Đã định danh thành công
            </h2>
            <p className="mt-1.5 max-w-[270px] text-[13.5px] leading-relaxed text-muted">
              Hồ sơ của bạn đã được xác thực{approvedTime ? ` lúc ${approvedTime}` : ''}. Mục Định danh & Bảo mật đã hiển thị tích xanh.
            </p>
          </section>

          <button
            type="button"
            onClick={onBack}
            className="h-12 w-full rounded-full bg-brand text-[14px] font-semibold text-white transition active:scale-[0.98]"
          >
            Quay lại Thông tin cá nhân
          </button>
        </div>
      </SubPage>
    );
  }

  // Luồng chụp ảnh 2 mặt CCCD
  const stepIndex = !frontImage ? 0 : !backImage ? 1 : 2;
  const bothReady = Boolean(frontImage && backImage);

  return (
    <SubPage title="Định danh CCCD" onBack={onBack}>
      <div className="flex shrink-0 flex-col gap-4 pb-4">
        {kyc.rejectReason && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-3 text-[13px] text-red-800 shadow-sm">
            <AlertTriangle size={17} strokeWidth={2} className="mt-0.5 shrink-0 text-red-600" />
            <div>
              <p className="font-semibold">Hồ sơ trước đây chưa được duyệt</p>
              <p className="mt-0.5 text-[12.5px]">Lý do: {kyc.rejectReason}. Vui lòng chụp lại rõ nét và gửi lại.</p>
            </div>
          </div>
        )}

        {/* Thanh tiến trình 3 bước */}
        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-white p-3 shadow-sm">
          {[
            { label: 'Mặt trước', done: Boolean(frontImage) },
            { label: 'Mặt sau', done: Boolean(backImage) },
            { label: 'Gửi duyệt', done: false },
          ].map((item, idx) => {
            const active = idx === stepIndex;
            return (
              <div key={item.label} className="flex flex-col items-center gap-1">
                <span
                  className={`grid size-7 place-items-center rounded-full text-[12px] font-semibold tabular-nums ${
                    item.done
                      ? 'bg-brand text-white'
                      : active
                        ? 'bg-brand-deep text-white ring-4 ring-mint'
                        : 'bg-canvas text-muted'
                  }`}
                >
                  {item.done ? <Check size={14} strokeWidth={2.4} /> : idx + 1}
                </span>
                <span
                  className={`text-[11.5px] whitespace-nowrap ${
                    active || item.done ? 'font-semibold text-ink' : 'text-muted'
                  }`}
                >
                  {item.label}
                </span>
              </div>
            );
          })}
        </div>

        {/* Camera trực tiếp với khung căn cước công dân */}
        {cameraOpen && (
          <section
            ref={cameraSectionRef}
            aria-label="Khung camera chụp CCCD"
            className="scroll-mt-3 overflow-hidden rounded-2xl bg-black shadow-md"
          >
            <div className="relative aspect-[4/3] w-full overflow-hidden">
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                onLoadedMetadata={(e) => {
                  if (e.currentTarget.videoWidth > 0) setCameraReady(true);
                }}
                onCanPlay={(e) => {
                  if (e.currentTarget.videoWidth > 0) setCameraReady(true);
                }}
                onPlaying={(e) => {
                  if (e.currentTarget.videoWidth > 0) setCameraReady(true);
                }}
                className="size-full object-cover"
              />
              {/* Lớp phủ mờ xung quanh & khung chuẩn CCCD */}
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-5">
                <p className="mb-2.5 rounded-full bg-black/55 px-3 py-1 text-[12px] font-medium text-white backdrop-blur-sm">
                  {cameraReady
                    ? activeSide === 'front'
                      ? 'Đặt mặt trước CCCD vào trong khung'
                      : 'Đặt mặt sau CCCD vào trong khung'
                    : 'Đang khởi động camera…'}
                </p>
                <div className="relative aspect-[1.586/1] w-[88%] rounded-xl shadow-[0_0_0_999px_rgba(0,0,0,0.48)]">
                  <span className="absolute -top-0.5 -left-0.5 size-6 rounded-tl-xl border-t-[3px] border-l-[3px] border-[#6ee7b7]" />
                  <span className="absolute -top-0.5 -right-0.5 size-6 rounded-tr-xl border-t-[3px] border-r-[3px] border-[#6ee7b7]" />
                  <span className="absolute -bottom-0.5 -left-0.5 size-6 rounded-bl-xl border-b-[3px] border-l-[3px] border-[#6ee7b7]" />
                  <span className="absolute -right-0.5 -bottom-0.5 size-6 rounded-br-xl border-r-[3px] border-b-[3px] border-[#6ee7b7]" />
                </div>
              </div>
            </div>

            {cameraError && (
              <p role="alert" className="bg-amber-950/90 px-4 py-2 text-[12px] leading-snug text-amber-100">
                {cameraError}
              </p>
            )}

            <div className="relative z-10 flex items-center justify-between gap-3 bg-[#09181f] px-4 py-3">
              <button
                type="button"
                onClick={stopCamera}
                className="h-11 rounded-full px-4 text-[13.5px] font-medium text-white/85 active:bg-white/10"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={captureFromCamera}
                className="flex h-11 cursor-pointer touch-manipulation items-center gap-2 rounded-full bg-[#f0d394] px-6 text-[14px] font-semibold text-[#231b06] transition active:scale-95"
              >
                <Camera size={17} strokeWidth={2} />
                <span>Chụp ảnh</span>
              </button>
            </div>
          </section>
        )}

        {!cameraOpen && cameraError && (
          <p role="alert" className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-[12.5px] leading-snug text-amber-900">
            {cameraError}
          </p>
        )}

        {/* Hai khung Mặt trước / Mặt sau */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => void handleFilePicked(e)}
          className="hidden"
          aria-hidden="true"
        />

        {(['front', 'back'] as const).map((side) => {
          const image = side === 'front' ? frontImage : backImage;
          const isFront = side === 'front';
          return (
            <section
              key={side}
              className={`rounded-2xl bg-white p-4 shadow-sm ${
                activeSide === side && !image ? 'ring-2 ring-brand/40' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[14.5px] font-semibold text-ink">
                  {isFront ? '1. Mặt trước CCCD' : '2. Mặt sau CCCD'}
                </h2>
                {image && (
                  <span className="inline-flex items-center gap-1 text-[12px] font-medium text-brand">
                    <Check size={14} strokeWidth={2.4} aria-hidden="true" />
                    Đã chụp
                  </span>
                )}
              </div>

              <div className="mt-3 overflow-hidden rounded-xl border border-dashed border-brand/30 bg-canvas">
                {image ? (
                  <img
                    src={image}
                    alt={isFront ? 'Ảnh mặt trước CCCD' : 'Ảnh mặt sau CCCD'}
                    className="block aspect-[1.586/1] w-full object-cover"
                  />
                ) : (
                  <div className="flex aspect-[1.586/1] flex-col items-center justify-center gap-1.5 px-4 text-center text-muted">
                    <Camera size={26} strokeWidth={1.6} className="text-brand/70" aria-hidden="true" />
                    <span className="text-[12.5px]">
                      {isFront
                        ? 'Chụp rõ ảnh có khuôn mặt, số CCCD và họ tên'
                        : 'Chụp rõ mã QR, đặc điểm nhận dạng và ngày cấp'}
                    </span>
                  </div>
                )}
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => void startCamera(side)}
                  className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-brand text-[13px] font-semibold text-white transition active:scale-[0.98]"
                >
                  <Camera size={16} strokeWidth={1.9} aria-hidden="true" />
                  <span>{image ? 'Chụp lại' : 'Mở camera'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveSide(side);
                    fileInputRef.current?.click();
                  }}
                  className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-mint text-[13px] font-medium text-brand transition active:scale-[0.98]"
                >
                  <Upload size={16} strokeWidth={1.9} aria-hidden="true" />
                  <span>Chọn ảnh</span>
                </button>
              </div>
            </section>
          );
        })}

        <button
          type="button"
          disabled={!bothReady || processingImage}
          onClick={handleSubmit}
          className="flex h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-brand-deep px-4 text-[14.5px] font-semibold text-white shadow-sm transition hover:bg-brand active:scale-[0.98] disabled:opacity-40"
        >
          <ShieldCheck size={18} strokeWidth={1.9} aria-hidden="true" />
          <span>{processingImage ? 'Đang nén ảnh CCCD...' : 'Gửi hồ sơ xét duyệt'}</span>
        </button>

        <p className="flex gap-2 px-1 text-[12px] leading-5 text-muted">
          <ShieldCheck size={17} strokeWidth={1.75} className="mt-0.5 shrink-0 text-brand" />
          Ảnh CCCD được nén tự động phía thiết bị và đồng bộ bảo mật để Quản trị viên kiểm tra duyệt hồ sơ.
        </p>
      </div>
    </SubPage>
  );
}
