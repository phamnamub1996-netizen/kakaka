import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Cloud,
  Eye,
  EyeOff,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import type { Account } from '../../hooks/useAccount';
import { ADMIN_AVATAR_URL, ADMIN_NAME } from './i18n';

interface AdminAuthGateProps {
  account: Account;
  onClose: () => void;
  onNotify: (text: string) => void;
}

export function AdminAuthGate({ account, onClose, onNotify }: AdminAuthGateProps) {
  const [adminUserInput, setAdminUserInput] = useState('');
  const [adminPassInput, setAdminPassInput] = useState('');
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [adminCredBusy, setAdminCredBusy] = useState(false);
  const [connectingAdminGoogle, setConnectingAdminGoogle] = useState(false);
  const [adminCredError, setAdminCredError] = useState<string | null>(null);

  const handleConnectAdminGoogle = async () => {
    setConnectingAdminGoogle(true);
    try {
      await account.signInWithGoogle();
      onNotify('Đã kết nối tài khoản Google Quản trị viên');
    } catch {
      onNotify('Chưa hoàn tất đăng nhập Google Admin. Vui lòng thử lại.');
    } finally {
      setConnectingAdminGoogle(false);
    }
  };

  const handleSwitchAdminGoogle = async () => {
    setConnectingAdminGoogle(true);
    try {
      await account.signOutFirebase();
      await account.signInWithGoogle();
    } catch {
      onNotify('Chưa hoàn tất chuyển tài khoản Google Admin.');
    } finally {
      setConnectingAdminGoogle(false);
    }
  };

  const handleAdminCredentialLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (adminCredBusy || connectingAdminGoogle) return;
    setAdminCredError(null);
    setAdminCredBusy(true);
    try {
      const res = await account.loginWithCredentials({
        username: adminUserInput,
        password: adminPassInput,
      });
      if (!res.ok || !res.isAdmin) {
        setAdminCredError(
          res.ok
            ? 'Tài khoản này không có quyền Quản trị viên.'
            : res.error,
        );
        return;
      }
      setAdminPassInput('');
      onNotify('Đăng nhập Quản trị viên thành công');
    } finally {
      setAdminCredBusy(false);
    }
  };

  return (
    <div className="admin-v2-root absolute inset-0 flex items-center justify-center overflow-y-auto p-4 pt-[calc(env(safe-area-inset-top,0px)+1rem)] pb-[calc(env(safe-area-inset-bottom,0px)+1rem)]">
      <div className="w-full max-w-md rounded-[28px] border border-white/10 bg-[#252642]/95 p-6 shadow-2xl backdrop-blur-md animate-scale-up">
        <div className="flex items-center gap-3.5">
          <img
            src={ADMIN_AVATAR_URL}
            alt={ADMIN_NAME}
            referrerPolicy="no-referrer"
            draggable={false}
            className="h-12 w-12 shrink-0 rounded-full object-cover ring-2 ring-[#584CF4]"
          />
          <div className="min-w-0">
            <h1 className="text-[17px] leading-snug font-extrabold text-white">
              Cổng Quản trị viên VinClub
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Đăng nhập tài khoản Quản trị viên hoặc Google Admin
            </p>
          </div>
        </div>

        {!account.authReady ? (
          <p className="mt-5 rounded-2xl bg-[#191930] p-4 text-center text-xs text-slate-300">
            Đang kiểm tra phiên đăng nhập Quản trị viên...
          </p>
        ) : (
          <div className="mt-5 space-y-4">
            {adminCredError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-2xl border border-[#F46B5B]/40 bg-[#F46B5B]/15 p-3 text-xs text-[#FFD1CB]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#F46B5B]" />
                <span>{adminCredError}</span>
              </div>
            )}

            <form onSubmit={handleAdminCredentialLogin} className="space-y-3.5" noValidate>
              <div>
                <label
                  htmlFor="admin-gate-username"
                  className="block text-xs font-semibold text-slate-300"
                >
                  Tài khoản Quản trị viên
                </label>
                <input
                  id="admin-gate-username"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  value={adminUserInput}
                  onChange={(e) => {
                    setAdminUserInput(e.target.value);
                    if (adminCredError) setAdminCredError(null);
                  }}
                  placeholder="Nhập tên tài khoản quản trị"
                  className="mt-1.5 h-12 w-full rounded-2xl border border-white/10 bg-[#191930] px-4 text-sm text-white placeholder:text-slate-500 focus:border-[#584CF4] focus:outline-none focus:ring-2 focus:ring-[#584CF4]/35"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-gate-password"
                  className="block text-xs font-semibold text-slate-300"
                >
                  Mật khẩu
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="admin-gate-password"
                    type={showAdminPass ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={adminPassInput}
                    onChange={(e) => {
                      setAdminPassInput(e.target.value);
                      if (adminCredError) setAdminCredError(null);
                    }}
                    placeholder="Nhập mật khẩu quản trị"
                    className="h-12 w-full rounded-2xl border border-white/10 bg-[#191930] px-4 pr-11 text-sm text-white placeholder:text-slate-500 focus:border-[#584CF4] focus:outline-none focus:ring-2 focus:ring-[#584CF4]/35"
                  />
                  <button
                    type="button"
                    aria-label={showAdminPass ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    onClick={() => setShowAdminPass((v) => !v)}
                    className="absolute top-0 right-0 grid h-12 w-11 place-items-center text-slate-400 hover:text-white"
                  >
                    {showAdminPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={adminCredBusy || connectingAdminGoogle}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#584CF4] text-sm font-bold text-white shadow-lg shadow-[#584CF4]/30 transition hover:bg-[#665BFF] active:scale-[0.99] disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>{adminCredBusy ? 'Đang xác thực...' : 'Đăng nhập Quản trị viên'}</span>
              </button>
            </form>

            <div className="flex items-center gap-3">
              <span className="h-px flex-1 bg-white/10" />
              <span className="text-[11px] text-slate-400">hoặc</span>
              <span className="h-px flex-1 bg-white/10" />
            </div>

            {!account.firebaseUser ? (
              <button
                type="button"
                disabled={connectingAdminGoogle || adminCredBusy}
                onClick={() => void handleConnectAdminGoogle()}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[#1BB97D] text-sm font-bold text-[#0E1726] transition hover:bg-[#22CE8C] disabled:opacity-60"
              >
                <Cloud className="h-4 w-4" />
                <span>
                  {connectingAdminGoogle ? 'Đang xác thực Google...' : 'Đăng nhập Google Admin'}
                </span>
              </button>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-start gap-2 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <span>
                    Đang đăng nhập Google: <strong>{account.firebaseUser.email}</strong> (chưa có quyền Admin).
                  </span>
                </div>
                <button
                  type="button"
                  disabled={connectingAdminGoogle || adminCredBusy}
                  onClick={() => void handleSwitchAdminGoogle()}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[#313358] text-sm font-semibold text-white transition hover:bg-[#3D406D] disabled:opacity-60"
                >
                  <LogOut className="h-4 w-4" />
                  <span>
                    {connectingAdminGoogle ? 'Đang chuyển tài khoản...' : 'Đổi tài khoản Google Admin'}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-4 flex h-11 w-full items-center justify-center gap-1.5 rounded-2xl border border-white/10 bg-[#1D1E36] text-xs font-semibold text-slate-300 hover:bg-[#2A2C4D] hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Về ứng dụng hội viên</span>
        </button>
      </div>
    </div>
  );
}
