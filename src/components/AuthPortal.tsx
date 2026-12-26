import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, Headset, Loader2, RotateCcw, X } from 'lucide-react';
import {
  isReservedAdminUsername,
  isValidReferralCode,
  isValidSixDigitPassword,
  isValidUsername,
  normalizeReferralCode,
  normalizeUsername,
  sanitizeSixDigitPassword,
} from '../lib/passwordAuth';
import type { AdminUserRecord, ReferralConfig } from '../types';

const LOGO_SRC = '/assets/aistudio/IMG_1947_2786c707.png';
const REMEMBERED_USERNAME_KEY = 'vinclub_remembered_username';

type AuthMode = 'login' | 'register';
type IntroStage = 'playing' | 'fading' | 'done';

interface AuthPortalProps {
  onLogin: (payload: {
    username: string;
    password: string;
  }) => Promise<{ ok: true; user: AdminUserRecord; isAdmin?: boolean } | { ok: false; error: string }>;
  onRegister: (payload: {
    fullName: string;
    username: string;
    password: string;
    confirmPassword: string;
    phone?: string;
    referralCode?: string;
  }) => Promise<{ ok: true; user: AdminUserRecord; firebaseSynced?: boolean } | { ok: false; error: string }>;
  onGoogleSignIn: () => Promise<unknown>;
  referralConfig?: ReferralConfig;
  onOpenSupport?: (presetMessage?: string) => void;
  onAuthSuccess?: (message: string, meta?: { isAdmin?: boolean }) => void;
}

interface AuroraBand {
  y: number;
  amp: number;
  k: number;
  sp: number;
  ph: number;
  h: number;
  w: number;
  a: number;
  c: [number, number, number][];
  rays?: HTMLCanvasElement[];
}

function createAuroraBands(): AuroraBand[] {
  return [
    {
      y: 212,
      amp: 30,
      k: 0.013,
      sp: 0.42,
      ph: 0.4,
      h: 150,
      w: 46,
      a: 0.62,
      c: [
        [255, 70, 150],
        [190, 90, 255],
        [60, 130, 255],
      ],
    },
    {
      y: 262,
      amp: 34,
      k: 0.011,
      sp: -0.34,
      ph: 2.1,
      h: 175,
      w: 58,
      a: 0.8,
      c: [
        [0, 190, 230],
        [40, 120, 255],
        [0, 205, 170],
      ],
    },
    {
      y: 298,
      amp: 22,
      k: 0.016,
      sp: 0.5,
      ph: 4.2,
      h: 95,
      w: 40,
      a: 0.5,
      c: [
        [255, 170, 30],
        [255, 80, 90],
        [255, 60, 170],
      ],
    },
    {
      y: 640,
      amp: 46,
      k: 0.01,
      sp: 0.3,
      ph: 1.2,
      h: 0,
      w: 110,
      a: 0.22,
      c: [
        [255, 120, 170],
        [255, 170, 90],
        [120, 150, 255],
      ],
    },
  ];
}

function mixRgb(palette: [number, number, number][], u: number): string {
  const clamped = Math.min(0.9999, Math.max(0, u)) * (palette.length - 1);
  const idx = Math.floor(clamped);
  const frac = clamped - idx;
  return palette[idx]
    .map((v, n) => Math.round(v + (palette[idx + 1][n] - v) * frac))
    .join(',');
}

function getRayCanvas(band: AuroraBand, slot: number): HTMLCanvasElement {
  band.rays = band.rays || [];
  if (!band.rays[slot]) {
    const strip = document.createElement('canvas');
    strip.width = 1;
    strip.height = 128;
    const ctx = strip.getContext('2d');
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 0, 128);
      const rgb = mixRgb(band.c, slot / 23);
      grad.addColorStop(0, `rgba(${rgb},0)`);
      grad.addColorStop(0.5, `rgba(${rgb},0.2)`);
      grad.addColorStop(0.86, `rgba(${rgb},0.85)`);
      grad.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1, 128);
    }
    band.rays[slot] = strip;
  }
  return band.rays[slot];
}

function AuroraCanvas({
  power,
  bandOffsetY,
}: {
  power: number;
  bandOffsetY: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const powerRef = useRef(power);
  const offsetRef = useRef(bandOffsetY);

  useEffect(() => {
    powerRef.current = power;
  }, [power]);

  useEffect(() => {
    offsetRef.current = bandOffsetY;
  }, [bandOffsetY]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const bands = createAuroraBands();
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    let rafId = 0;
    let gain = powerRef.current;
    let currentOffset = offsetRef.current;
    const t0 = performance.now();

    const paint = (t: number) => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(360, Math.round(rect.width || window.innerWidth || 390));
      const height = 844;
      const dpr = Math.min(window.devicePixelRatio || 2, 2);

      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }

      const g = canvas.getContext('2d');
      if (!g) return;

      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, width, height);
      g.globalCompositeOperation = 'multiply';

      const kScale = 390 / width;
      const rayStep = width > 720 ? 3 : 2;

      for (const b of bands) {
        const base = b.h ? b.y + currentOffset : b.y;
        const k = b.k * Math.max(0.45, Math.min(1, kScale * 1.18));
        const Y = (x: number) =>
          base +
          b.amp * Math.sin(x * k + t * b.sp + b.ph) +
          b.amp * 0.4 * Math.sin(x * k * 2.3 - t * b.sp * 1.3 + b.ph * 2);

        if (b.h) {
          for (let x = 0; x < width; x += rayStep) {
            const r =
              0.62 +
              0.22 * Math.sin(x * 0.085 * kScale + t * 0.8 + b.ph) +
              0.16 * Math.sin(x * 0.21 * kScale - t * 0.6);
            const h = b.h * (0.55 + 0.45 * r);
            g.globalAlpha = b.a * gain * (0.35 + 0.65 * r);
            const slot = Math.min(23, Math.max(0, Math.floor((x / width) * 23.99)));
            g.drawImage(getRayCanvas(b, slot), x, Y(x) - h * 0.86, rayStep + 0.6, h);
          }
        }

        const grad = g.createLinearGradient(0, 0, width, 0);
        b.c.forEach((rgb, i) => {
          grad.addColorStop(i / (b.c.length - 1), `rgb(${rgb.join(',')})`);
        });
        g.strokeStyle = grad;
        g.lineWidth = 0.9;

        const ribbonCount = 30;
        const xStep = width > 720 ? 10 : 6;
        for (let j = 0; j < ribbonCount; j++) {
          const q = j / (ribbonCount - 1) - 0.5;
          g.globalAlpha = b.a * gain * (0.28 + 0.5 * Math.abs(q));
          g.beginPath();
          for (let x = -xStep; x <= width + xStep; x += xStep) {
            const y =
              Y(x) +
              q * b.w * (0.25 + Math.sin(x * 0.012 * kScale + t * 0.35 + b.ph)) +
              5 * Math.sin(x * 0.03 * kScale + q * 3 + t * 0.5);
            if (x < 0) g.moveTo(x, y);
            else g.lineTo(x, y);
          }
          g.stroke();
        }
      }
    };

    const tick = (now: number) => {
      const still = mq.matches;
      gain = still ? powerRef.current : gain + (powerRef.current - gain) * 0.04;
      currentOffset = still
        ? offsetRef.current
        : currentOffset + (offsetRef.current - currentOffset) * 0.08;
      paint(still ? 9 : 9 + (now - t0) / 1000);
      if (!still) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const restart = () => {
      window.cancelAnimationFrame(rafId);
      tick(performance.now());
    };

    const handleResize = () => {
      if (mq.matches) paint(9);
    };

    mq.addEventListener('change', restart);
    window.addEventListener('resize', handleResize);
    restart();

    return () => {
      window.cancelAnimationFrame(rafId);
      mq.removeEventListener('change', restart);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute top-0 left-0 block h-[844px] w-full"
    />
  );
}

function GoogleMark() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.87-3a7.17 7.17 0 0 1-10.67-3.77H1.41v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.41 14.32a7.2 7.2 0 0 1 0-4.64V6.59H1.41a12 12 0 0 0 0 10.82l4-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.23 0 12 0A12 12 0 0 0 1.41 6.59l4 3.09A7.16 7.16 0 0 1 12 4.75Z"
      />
    </svg>
  );
}

const auroraInputLogin =
  'h-[52px] w-full rounded-[14px] border-2 border-[#C9BDF2] bg-white px-4 text-[16px] font-medium text-[#2A1458] placeholder:text-[#6A618F] transition-colors focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#1F6FE5]';

const auroraInputRegister =
  'h-[50px] w-full rounded-[14px] border-2 border-[#C9BDF2] bg-white px-4 text-[16px] font-medium text-[#2A1458] placeholder:text-[#6A618F] transition-colors focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#1F6FE5]';

export default function AuthPortal({
  onLogin,
  onRegister,
  onGoogleSignIn,
  referralConfig,
  onOpenSupport,
  onAuthSuccess,
}: AuthPortalProps) {
  const [introStage, setIntroStage] = useState<IntroStage>(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return 'done';
    }
    return 'playing';
  });
  const [introRunId, setIntroRunId] = useState(0);
  const [logoFailed, setLogoFailed] = useState(false);

  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState(() => {
    try {
      return window.localStorage.getItem(REMEMBERED_USERNAME_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loginTried, setLoginTried] = useState(false);
  const [registerTried, setRegisterTried] = useState(false);
  const [loginDoneBoost, setLoginDoneBoost] = useState(false);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    if (introStage !== 'playing') return undefined;

    const fadeTimer = window.setTimeout(() => {
      setIntroStage('fading');
    }, 2300);
    const doneTimer = window.setTimeout(() => {
      setIntroStage('done');
    }, 2800);
    timersRef.current = [fadeTimer, doneTimer];

    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, [introStage, introRunId]);

  const skipIntro = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    setIntroStage('done');
  };

  const replayIntro = () => {
    setIntroRunId((n) => n + 1);
    setIntroStage('playing');
  };

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    setLoginTried(false);
    setRegisterTried(false);
    setLoginDoneBoost(false);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
  };

  const isAdminLoginInput = mode === 'login' && isReservedAdminUsername(username);

  const registerChecks = useMemo(() => {
    const cleanPhone = phone.replace(/[\s.-]/g, '');
    const phoneDigits = cleanPhone.replace(/\D/g, '');
    return {
      name: fullName.trim().length >= 2,
      user: isValidUsername(username) && !isReservedAdminUsername(username),
      phone:
        /^(0|\+?84)\d{9}$/.test(cleanPhone) ||
        (phoneDigits.length >= 9 && phoneDigits.length <= 12),
      pw: isValidSixDigitPassword(password),
      pw2: confirmPassword !== '' && confirmPassword === password,
      ref: isValidReferralCode(
        referralCode,
        referralConfig?.codes,
        referralConfig?.required ?? true,
      ),
      agree: agreeTerms,
    };
  }, [
    fullName,
    username,
    phone,
    password,
    confirmPassword,
    referralCode,
    referralConfig,
    agreeTerms,
  ]);

  const registerCompletedSteps = useMemo(
    () =>
      [
        registerChecks.name,
        registerChecks.user,
        registerChecks.phone,
        registerChecks.pw,
        registerChecks.pw2,
        registerChecks.ref,
        registerChecks.agree,
      ].filter(Boolean).length,
    [registerChecks],
  );

  const auroraPower =
    mode === 'login' ? (loginDoneBoost ? 1.3 : 1) : 0.8 + 0.075 * registerCompletedSteps;
  const auroraOffsetY = mode === 'login' ? -12 : -76;

  const loginUsernameErr = loginTried && !username.trim() ? 'Chưa nhập' : '';
  const loginPasswordErr = (() => {
    if (!loginTried) return '';
    if (!password) return 'Chưa nhập';
    if (!isAdminLoginInput && !isValidSixDigitPassword(password)) return 'Cần đủ 6 chữ số';
    return '';
  })();

  const handleLoginSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || googleBusy) return;
    setLoginTried(true);
    setError(null);

    if (!username.trim() || !password) return;
    if (!isAdminLoginInput && !isValidSixDigitPassword(password)) return;

    setBusy(true);
    try {
      const res = await onLogin({ username, password });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setLoginDoneBoost(true);
      try {
        window.localStorage.setItem(REMEMBERED_USERNAME_KEY, normalizeUsername(username));
      } catch {
        // Bỏ qua nếu trình duyệt chặn lưu trữ
      }
      if (res.isAdmin) {
        onAuthSuccess?.('Đăng nhập trang Quản trị viên thành công', { isAdmin: true });
      } else {
        onAuthSuccess?.(`Chào mừng trở lại, ${res.user.fullName}`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || googleBusy) return;
    setRegisterTried(true);
    setError(null);

    if (registerCompletedSteps < 7) return;

    setBusy(true);
    try {
      const res = await onRegister({
        fullName,
        username,
        phone,
        password,
        confirmPassword,
        referralCode: normalizeReferralCode(referralCode),
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      try {
        window.localStorage.setItem(REMEMBERED_USERNAME_KEY, normalizeUsername(username));
      } catch {
        // Bỏ qua nếu trình duyệt chặn lưu trữ
      }
      onAuthSuccess?.(`Đăng ký thành công. Chào mừng ${res.user.fullName} đến với VinClub`);
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (busy || googleBusy) return;
    setError(null);
    setGoogleBusy(true);
    try {
      await onGoogleSignIn();
      onAuthSuccess?.('Đăng nhập Google thành công');
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError(null);
      } else {
        setError('Không thể đăng nhập bằng Google lúc này. Vui lòng thử lại.');
      }
    } finally {
      setGoogleBusy(false);
    }
  };

  const handlePasswordChange = (raw: string) => {
    if (isAdminLoginInput) {
      setPassword(raw);
    } else {
      setPassword(sanitizeSixDigitPassword(raw));
    }
    setLoginDoneBoost(false);
    if (error) setError(null);
  };

  return (
    <div className="bg-aurora-light font-aurora-sans relative h-full w-full overflow-y-auto text-[#1B0B66]">
      {/* Màn hình chính Cực quang sáng */}
      <div
        aria-hidden={introStage === 'playing'}
        className={`relative min-h-full w-full overflow-x-hidden transition-opacity duration-500 ${
          introStage === 'playing' ? 'pointer-events-none opacity-0' : 'opacity-100'
        }`}
      >
        <AuroraCanvas power={auroraPower} bandOffsetY={auroraOffsetY} />

        {/* Nút xem lại hiệu ứng mở đầu tinh tế ở góc trên phải */}
        <div className="relative z-10 mx-auto flex w-full max-w-[440px] justify-end px-4 pt-[calc(env(safe-area-inset-top,0px)+0.75rem)]">
          <button
            type="button"
            onClick={replayIntro}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold text-[#1B0B66]/75 transition-colors hover:text-[#B8124F] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#1F6FE5]"
          >
            <RotateCcw size={13.5} strokeWidth={2} aria-hidden="true" />
            <span>Xem lại mở đầu</span>
          </button>
        </div>

        {/* Khối nội dung căn giữa tự nhiên trên cả di động và máy tính */}
        <main className="relative z-10 mx-auto flex w-full max-w-[440px] flex-col px-6 pb-10">
          {/* Logo VinClub nền trong suốt + tiêu đề chào mừng đầu trang */}
          <div
            className={`relative flex flex-col items-center justify-center text-center transition-all duration-300 ${
              mode === 'login' ? 'pt-3 pb-6 sm:pt-5 sm:pb-7' : 'pt-0 pb-4 sm:pt-1 sm:pb-5'
            }`}
          >
            <div className="relative flex items-center justify-center">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-5 rounded-full bg-white/70 blur-2xl"
              />
              {!logoFailed ? (
                <img
                  src={LOGO_SRC}
                  alt="Logo VinClub"
                  referrerPolicy="no-referrer"
                  draggable={false}
                  onError={() => setLogoFailed(true)}
                  className={`relative aspect-[544/367] max-w-[62vw] object-contain drop-shadow-[0_6px_18px_rgba(27,11,102,0.14)] select-none transition-all duration-300 ${
                    mode === 'login' ? 'w-[196px] sm:w-[232px]' : 'w-[156px] sm:w-[180px]'
                  }`}
                />
              ) : (
                <span className="font-aurora-display relative text-[clamp(1.6rem,7vw,2rem)] font-extrabold tracking-[0.08em] text-[#1B0B66]">
                  VINCLUB
                </span>
              )}
            </div>

            <div className="relative mt-2.5 flex w-full max-w-[360px] flex-col items-center">
              <span className="inline-flex max-w-full items-center rounded-full border border-[#C9BDF2]/80 bg-white/80 px-3 py-1 text-center text-[clamp(0.62rem,2.7vw,0.68rem)] font-bold tracking-[0.1em] text-[#5A22A8] uppercase shadow-2xs backdrop-blur-xs">
                {mode === 'login' ? 'Hệ sinh thái đặc quyền VinGroup' : 'Gia nhập hội viên VinClub'}
              </span>
              <h1 className="font-aurora-display mt-2.5 text-[clamp(1.3rem,5.8vw,1.625rem)] leading-tight font-extrabold tracking-tight text-[#1B0B66]">
                {mode === 'login' ? 'Chào mừng trở lại' : 'Khởi tạo tài khoản mới'}
              </h1>
              <p className="mt-1.5 text-[clamp(0.78rem,3.4vw,0.875rem)] leading-relaxed text-[#4E427A]">
                {mode === 'login'
                  ? 'Đăng nhập để quản lý thẻ hội viên, số dư VNĐ và các đặc quyền dành riêng cho bạn.'
                  : 'Mở khóa đặc quyền Vinhomes, VinFast, Vinpearl cùng hệ sinh thái đầu tư minh bạch.'}
              </p>
            </div>
          </div>

          {/* Thông báo lỗi hệ thống (nếu có) */}
          {error && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-[14px] border-2 border-[#F5B4CA] bg-white/95 px-3.5 py-2.5 text-[13.5px] leading-snug font-medium text-[#B8124F] shadow-xs"
            >
              <AlertCircle size={17} strokeWidth={2.1} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1 break-words">{error}</span>
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleLoginSubmit} noValidate className="flex flex-col">
              <div className="flex flex-col gap-3.5">
                {/* Tên tài khoản */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[14px] leading-5">
                    <label htmlFor="auth-login-id" className="font-semibold text-[#1B0B66]">
                      Tên tài khoản
                    </label>
                    <span role="alert" className="text-[12.5px] font-semibold text-[#B8124F]">
                      {loginUsernameErr}
                    </span>
                  </div>
                  <input
                    id="auth-login-id"
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={username}
                    onChange={(e) => {
                      const next = e.target.value;
                      setUsername(next);
                      setLoginDoneBoost(false);
                      if (error) setError(null);
                      if (!isReservedAdminUsername(next) && password && !/^\d*$/.test(password)) {
                        setPassword(sanitizeSixDigitPassword(password));
                      }
                    }}
                    className={auroraInputLogin}
                  />
                </div>

                {/* Mật khẩu (tự động hỗ trợ mật khẩu quản trị viên khi nhập tài khoản Admin) */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[14px] leading-5">
                    <label htmlFor="auth-login-pw" className="font-semibold text-[#1B0B66]">
                      Mật khẩu
                    </label>
                    <span role="alert" className="text-[12.5px] font-semibold text-[#B8124F]">
                      {loginPasswordErr}
                    </span>
                  </div>
                  <div className="relative">
                    <input
                      id="auth-login-pw"
                      type={showPassword ? 'text' : 'password'}
                      inputMode={isAdminLoginInput ? 'text' : 'numeric'}
                      maxLength={isAdminLoginInput ? 128 : 6}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => handlePasswordChange(e.target.value)}
                      className={`${auroraInputLogin} pr-[72px] ${
                        !isAdminLoginInput && password ? 'tracking-[0.18em] tabular-nums' : ''
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute top-1 right-1 h-[44px] min-w-[60px] rounded-[10px] bg-transparent text-[14px] font-semibold text-[#5A22A8] transition-colors hover:text-[#3A1272] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#1F6FE5]"
                    >
                      {showPassword ? 'Ẩn' : 'Hiện'}
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setForgotOpen(true)}
                className="flex h-[44px] self-end items-center text-[14px] font-semibold text-[#B8124F] transition-colors hover:text-[#7D0A35] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#1F6FE5]"
              >
                Quên mật khẩu?
              </button>

              <button
                type="submit"
                disabled={busy || googleBusy}
                className="flex h-[56px] w-full items-center justify-center gap-2 rounded-[28px] bg-[#D81B60] text-[17px] font-bold text-white shadow-[0_10px_24px_rgba(216,27,96,0.24)] transition hover:bg-[#c21655] active:scale-[0.99] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#1F6FE5] disabled:cursor-not-allowed disabled:opacity-65"
              >
                {busy && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}
                <span>{busy ? 'Đang đăng nhập...' : 'Đăng nhập'}</span>
              </button>

              <button
                type="button"
                disabled={busy || googleBusy}
                onClick={handleGoogleLogin}
                className="mt-2.5 flex h-[52px] w-full items-center justify-center gap-2.5 rounded-[26px] border-2 border-[#C9BDF2] bg-white text-[16px] font-semibold text-[#1B0B66] transition hover:bg-[#FAF7FF] active:scale-[0.99] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#1F6FE5] disabled:cursor-not-allowed disabled:opacity-65"
              >
                {googleBusy ? (
                  <Loader2 size={18} className="animate-spin text-[#5A22A8]" aria-hidden="true" />
                ) : (
                  <GoogleMark />
                )}
                <span>Tiếp tục với Google</span>
              </button>

              <p className="mt-1.5 flex items-center justify-center gap-1.5 text-[15px] text-[#1B0B66]">
                <span>Chưa có tài khoản?</span>
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className="inline-flex h-[44px] items-center font-bold text-[#B8124F] transition-colors hover:text-[#7D0A35] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#1F6FE5]"
                >
                  Đăng ký
                </button>
              </p>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit} noValidate className="flex flex-col">
              <div className="flex flex-col gap-3">
                {/* Họ và tên */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[14px] leading-5">
                    <label htmlFor="auth-reg-name" className="font-semibold text-[#1B0B66]">
                      Họ và tên
                    </label>
                    <span role="alert" className="font-semibold text-[#B8124F]">
                      {registerTried && !registerChecks.name ? 'Chưa nhập tên' : ''}
                    </span>
                  </div>
                  <input
                    id="auth-reg-name"
                    type="text"
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      if (error) setError(null);
                    }}
                    className={auroraInputRegister}
                  />
                </div>

                {/* Tên tài khoản */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[14px] leading-5">
                    <label htmlFor="auth-reg-user" className="font-semibold text-[#1B0B66]">
                      Tên tài khoản
                    </label>
                    <span role="alert" className="font-semibold text-[#B8124F]">
                      {registerTried && !registerChecks.user
                        ? isReservedAdminUsername(username)
                          ? 'Tên đã được sử dụng'
                          : 'Cần 4–32 chữ không dấu, số'
                        : ''}
                    </span>
                  </div>
                  <input
                    id="auth-reg-user"
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value.toLowerCase());
                      if (error) setError(null);
                    }}
                    className={auroraInputRegister}
                  />
                </div>

                {/* Số điện thoại */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[14px] leading-5">
                    <label htmlFor="auth-reg-phone" className="font-semibold text-[#1B0B66]">
                      Số điện thoại
                    </label>
                    <span role="alert" className="font-semibold text-[#B8124F]">
                      {registerTried && !registerChecks.phone ? 'Cần đủ 10 số' : ''}
                    </span>
                  </div>
                  <input
                    id="auth-reg-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      if (error) setError(null);
                    }}
                    className={`${auroraInputRegister} tabular-nums`}
                  />
                </div>

                {/* Mật khẩu */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[14px] leading-5">
                    <label htmlFor="auth-reg-pw" className="font-semibold text-[#1B0B66]">
                      Mật khẩu
                    </label>
                    <span role="alert" className="font-semibold text-[#B8124F]">
                      {registerTried && !registerChecks.pw ? 'Cần đủ 6 chữ số' : ''}
                    </span>
                  </div>
                  <div className="relative">
                    <input
                      id="auth-reg-pw"
                      type={showPassword ? 'text' : 'password'}
                      inputMode="numeric"
                      maxLength={6}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => {
                        setPassword(sanitizeSixDigitPassword(e.target.value));
                        if (error) setError(null);
                      }}
                      className={`${auroraInputRegister} pr-[72px] ${
                        password ? 'tracking-[0.18em] tabular-nums' : ''
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute top-[3px] right-1 h-[44px] min-w-[60px] rounded-[10px] bg-transparent text-[14px] font-semibold text-[#5A22A8] transition-colors hover:text-[#3A1272] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#1F6FE5]"
                    >
                      {showPassword ? 'Ẩn' : 'Hiện'}
                    </button>
                  </div>
                </div>

                {/* Nhập lại mật khẩu 6 số */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[14px] leading-5">
                    <label htmlFor="auth-reg-pw2" className="font-semibold text-[#1B0B66]">
                      Nhập lại mật khẩu
                    </label>
                    <span role="alert" className="font-semibold text-[#B8124F]">
                      {registerTried && !registerChecks.pw2 ? 'Chưa khớp' : ''}
                    </span>
                  </div>
                  <div className="relative">
                    <input
                      id="auth-reg-pw2"
                      type={showConfirmPassword ? 'text' : 'password'}
                      inputMode="numeric"
                      maxLength={6}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(sanitizeSixDigitPassword(e.target.value));
                        if (error) setError(null);
                      }}
                      className={`${auroraInputRegister} pr-[72px] ${
                        confirmPassword ? 'tracking-[0.18em] tabular-nums' : ''
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      className="absolute top-[3px] right-1 h-[44px] min-w-[60px] rounded-[10px] bg-transparent text-[14px] font-semibold text-[#5A22A8] transition-colors hover:text-[#3A1272] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#1F6FE5]"
                    >
                      {showConfirmPassword ? 'Ẩn' : 'Hiện'}
                    </button>
                  </div>
                </div>

                {/* Mã giới thiệu (bắt buộc: V-ECU) */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[14px] leading-5">
                    <label htmlFor="auth-reg-ref" className="font-semibold text-[#1B0B66]">
                      Mã giới thiệu{referralConfig && !referralConfig.required ? ' (Tùy chọn)' : ''}
                    </label>
                    <span role="alert" className="font-semibold text-[#B8124F]">
                      {registerTried && !registerChecks.ref
                        ? !referralCode.trim()
                          ? 'Chưa nhập mã'
                          : 'Mã không hợp lệ'
                        : ''}
                    </span>
                  </div>
                  <input
                    id="auth-reg-ref"
                    type="text"
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    required={referralConfig ? referralConfig.required : true}
                    value={referralCode}
                    onChange={(e) => {
                      setReferralCode(e.target.value.toUpperCase());
                      if (error) setError(null);
                    }}
                    className={`${auroraInputRegister} tracking-[0.06em] uppercase`}
                  />
                </div>
              </div>

              {/* Đồng ý điều khoản sử dụng */}
              <label className="my-1.5 flex min-h-[44px] cursor-pointer items-center gap-2.5 text-[14px] leading-5 text-[#1B0B66] select-none">
                <input
                  type="checkbox"
                  checked={agreeTerms}
                  onChange={(e) => setAgreeTerms(e.target.checked)}
                  className="size-[22px] shrink-0 accent-[#D81B60]"
                />
                <span>Tôi đồng ý với điều khoản sử dụng</span>
                <span role="alert" className="ml-auto font-semibold text-[#B8124F]">
                  {registerTried && !agreeTerms ? 'Cần chọn' : ''}
                </span>
              </label>

              <button
                type="submit"
                disabled={busy || googleBusy}
                className="flex h-[56px] w-full items-center justify-center gap-2 rounded-[28px] bg-[#D81B60] text-[17px] font-bold text-white shadow-[0_10px_24px_rgba(216,27,96,0.24)] transition hover:bg-[#c21655] active:scale-[0.99] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#1F6FE5] disabled:cursor-not-allowed disabled:opacity-65"
              >
                {busy && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}
                <span>{busy ? 'Đang tạo tài khoản...' : 'Tạo tài khoản'}</span>
              </button>

              <button
                type="button"
                disabled={busy || googleBusy}
                onClick={handleGoogleLogin}
                className="mt-2.5 flex h-[52px] w-full items-center justify-center gap-2.5 rounded-[26px] border-2 border-[#C9BDF2] bg-white text-[16px] font-semibold text-[#1B0B66] transition hover:bg-[#FAF7FF] active:scale-[0.99] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#1F6FE5] disabled:cursor-not-allowed disabled:opacity-65"
              >
                {googleBusy ? (
                  <Loader2 size={18} className="animate-spin text-[#5A22A8]" aria-hidden="true" />
                ) : (
                  <GoogleMark />
                )}
                <span>Tiếp tục với Google</span>
              </button>

              <p className="mt-1 flex items-center justify-center gap-1.5 text-[15px] text-[#1B0B66]">
                <span>Đã có tài khoản?</span>
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="inline-flex h-[44px] items-center font-bold text-[#B8124F] transition-colors hover:text-[#7D0A35] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#1F6FE5]"
                >
                  Đăng nhập
                </button>
              </p>
            </form>
          )}
        </main>
      </div>

      {/* Hiệu ứng mở đầu Cực quang sáng: Logo VinClub từ từ hiện ra đầy đủ */}
      {introStage !== 'done' && (
        <div
          key={introRunId}
          aria-label="Hiệu ứng giới thiệu logo VinClub"
          className={`bg-aurora-light fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden px-6 transition-all duration-500 ${
            introStage === 'fading' ? 'pointer-events-none scale-[1.015] opacity-0' : 'opacity-100'
          }`}
        >
          <AuroraCanvas power={1.15} bandOffsetY={24} />

          <div className="relative z-10 flex w-full max-w-[300px] flex-col items-center sm:max-w-[360px]">
            <div className="relative w-full overflow-hidden">
              <div
                aria-hidden="true"
                className="animate-vinclub-aura pointer-events-none absolute -inset-4 rounded-full bg-white/80 blur-2xl"
              />
              {!logoFailed ? (
                <img
                  src={LOGO_SRC}
                  alt="VinClub"
                  referrerPolicy="no-referrer"
                  draggable={false}
                  onError={() => setLogoFailed(true)}
                  className="animate-vinclub-logo relative aspect-[544/367] w-full object-contain drop-shadow-[0_10px_28px_rgba(27,11,102,0.16)] select-none"
                />
              ) : (
                <div className="animate-vinclub-logo flex aspect-[16/10] w-full items-center justify-center">
                  <span className="font-aurora-display text-[36px] font-extrabold tracking-[0.14em] text-[#1B0B66]">
                    VINCLUB
                  </span>
                </div>
              )}

              <div
                aria-hidden="true"
                className="animate-vinclub-sheen pointer-events-none absolute inset-y-0 -left-1/3 w-1/2 bg-linear-[105deg,transparent_0%,rgba(255,255,255,0.72)_48%,transparent_100%]"
              />
            </div>

            <div
              aria-hidden="true"
              className="animate-vinclub-line mt-4 h-[2px] w-28 origin-center rounded-full bg-linear-to-r from-transparent via-[#D81B60]/70 to-transparent"
            />
            <p className="animate-vinclub-subtitle mt-3 text-center text-[13.5px] font-medium tracking-[0.04em] text-[#1B0B66]/80">
              Hệ sinh thái đặc quyền hội viên
            </p>
            <div
              aria-hidden="true"
              className="mt-6 h-[3px] w-36 overflow-hidden rounded-full bg-[#C9BDF2]/45"
            >
              <div className="animate-vinclub-progress h-full w-full origin-left rounded-full bg-linear-to-r from-[#5A22A8] via-[#D81B60] to-[#00BEE6]" />
            </div>
          </div>

          <button
            type="button"
            onClick={skipIntro}
            className="absolute right-5 bottom-6 z-10 min-h-[44px] rounded-full bg-white/75 px-4 text-[13px] font-semibold text-[#1B0B66] backdrop-blur-xs transition-colors hover:bg-white hover:text-[#B8124F] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#1F6FE5] sm:right-8 sm:bottom-8"
          >
            Bỏ qua
          </button>
        </div>
      )}

      {/* Hộp thoại hỗ trợ Quên mật khẩu */}
      {forgotOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Hỗ trợ khôi phục mật khẩu"
          onClick={() => setForgotOpen(false)}
          className="fixed inset-0 z-[110] flex items-end justify-center bg-[#1B0B66]/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-rise w-full rounded-t-[28px] bg-white p-6 text-[#1B0B66] shadow-2xl sm:max-w-md sm:rounded-[28px]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-aurora-display text-[19px] font-extrabold tracking-tight text-[#1B0B66]">
                  Hỗ trợ khôi phục mật khẩu
                </h3>
                <p className="mt-1 text-[13px] text-[#6A618F]">
                  Bảo vệ an toàn tài khoản hội viên VinClub
                </p>
              </div>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setForgotOpen(false)}
                className="-mr-1 grid size-11 shrink-0 place-items-center rounded-full text-[#6A618F] hover:bg-[#F5F0FF] hover:text-[#1B0B66]"
              >
                <X size={19} strokeWidth={2} />
              </button>
            </div>

            <p className="mt-4 text-[14px] leading-relaxed text-[#2A1458]">
              Để đảm bảo an toàn số dư và thông tin hội viên, vui lòng liên hệ trực tiếp bộ phận{' '}
              <strong className="font-bold text-[#1B0B66]">CSKH VinClub 24/7</strong> để xác minh
              chủ sở hữu và cấp lại mật khẩu 6 số
              {username.trim() ? ` cho tài khoản "${normalizeUsername(username)}"` : ''}.
            </p>

            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
              {onOpenSupport && (
                <button
                  type="button"
                  onClick={() => {
                    const target = username.trim() ? normalizeUsername(username) : '';
                    setForgotOpen(false);
                    onOpenSupport(
                      target
                        ? `Xin chào CSKH, tôi cần hỗ trợ khôi phục mật khẩu 6 số cho tài khoản "${target}".`
                        : 'Xin chào CSKH, tôi cần hỗ trợ khôi phục mật khẩu đăng nhập 6 số tài khoản VinClub.',
                    );
                  }}
                  className="flex h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-[#D81B60] px-4 text-[14.5px] font-bold text-white transition hover:bg-[#c21655]"
                >
                  <Headset size={17} aria-hidden="true" />
                  <span>Liên hệ CSKH ngay</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                className="h-[48px] rounded-full border-2 border-[#C9BDF2] bg-white px-5 text-[14.5px] font-semibold text-[#1B0B66] transition hover:bg-[#FAF7FF]"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
