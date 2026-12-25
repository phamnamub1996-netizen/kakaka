import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

function formatFriendlyError(error: Error): string {
  try {
    const parsed = JSON.parse(error.message) as { error?: string; operationType?: string };
    if (parsed && typeof parsed.error === 'string') {
      if (parsed.error.toLowerCase().includes('permission') || parsed.error.includes('PERMISSION_DENIED')) {
        return 'Tài khoản chưa đủ quyền truy cập dữ liệu này hoặc phiên đăng nhập đã hết hạn.';
      }
      if (parsed.error.toLowerCase().includes('offline') || parsed.error.toLowerCase().includes('network')) {
        return 'Không thể kết nối tới máy chủ dữ liệu. Vui lòng kiểm tra đường truyền mạng.';
      }
      return 'Đã xảy ra lỗi khi đồng bộ dữ liệu với máy chủ.';
    }
  } catch {
    // Không phải lỗi JSON Firestore có cấu trúc
  }
  return error.message || 'Ứng dụng gặp sự cố ngoài dự kiến. Vui lòng tải lại trang.';
}

export default class FirebaseErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: formatFriendlyError(error),
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info.componentStack);
  }

  handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-dvh w-full items-center justify-center bg-[#06283d] p-6 font-sans text-white">
          <div className="w-full max-w-sm rounded-3xl border border-white/15 bg-white/10 p-6 text-center shadow-2xl backdrop-blur-xl">
            <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-amber-400/20 text-amber-300">
              <ShieldAlert size={28} strokeWidth={1.9} />
            </div>
            <h1 className="mt-4 text-lg font-bold tracking-tight">Đã xảy ra sự cố kết nối</h1>
            <p className="mt-2 text-sm leading-relaxed text-white/80">{this.state.message}</p>
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-linear-to-r from-[#077d8e] to-[#16d5d6] text-sm font-semibold text-white shadow-lg transition hover:brightness-105 active:scale-[0.98]"
            >
              <RefreshCw size={16} />
              <span>Tải lại ứng dụng</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
