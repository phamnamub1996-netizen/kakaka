/**
 * Cơ chế tự động xóa tin nhắn CSKH 1 chiều phía người dùng
 * sau khi rời khỏi khung chat quá 10 phút.
 *
 * Lưu ý: Chỉ ẩn/xóa lịch sử hiển thị ở phía người dùng;
 * toàn bộ tin nhắn trên Firestore và Trang Quản trị viên vẫn được giữ nguyên.
 */

export const CSKH_AUTO_CLEAR_MS = 10 * 60 * 1000; // 10 phút

const STORAGE_PREFIX = 'vinclub_cskh_user_clear_v1_';

export interface CskhAutoClearState {
  leftAt: number | null;
  clearedBeforeMs: number;
}

function getStorageKey(userId: string): string {
  return `${STORAGE_PREFIX}${userId || 'guest'}`;
}

export function readCskhAutoClearState(userId: string): CskhAutoClearState {
  if (typeof window === 'undefined' || !userId) {
    return { leftAt: null, clearedBeforeMs: 0 };
  }
  try {
    const raw = window.localStorage.getItem(getStorageKey(userId));
    if (!raw) return { leftAt: null, clearedBeforeMs: 0 };
    const parsed = JSON.parse(raw) as Partial<CskhAutoClearState>;
    const leftAt =
      typeof parsed.leftAt === 'number' && Number.isFinite(parsed.leftAt) && parsed.leftAt > 0
        ? parsed.leftAt
        : null;
    const clearedBeforeMs =
      typeof parsed.clearedBeforeMs === 'number' &&
      Number.isFinite(parsed.clearedBeforeMs) &&
      parsed.clearedBeforeMs > 0
        ? parsed.clearedBeforeMs
        : 0;
    return { leftAt, clearedBeforeMs };
  } catch {
    return { leftAt: null, clearedBeforeMs: 0 };
  }
}

export function writeCskhAutoClearState(userId: string, state: CskhAutoClearState): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    window.localStorage.setItem(getStorageKey(userId), JSON.stringify(state));
  } catch {
    // Bỏ qua nếu bộ nhớ cục bộ bị khóa trong chế độ duyệt ẩn danh
  }
}

/** Ghi nhận thời điểm người dùng vừa rời khỏi khung chat CSKH. */
export function markUserLeftCskh(userId: string, now = Date.now()): CskhAutoClearState {
  const prev = readCskhAutoClearState(userId);
  const next: CskhAutoClearState = {
    leftAt: prev.leftAt ?? now,
    clearedBeforeMs: prev.clearedBeforeMs,
  };
  writeCskhAutoClearState(userId, next);
  return next;
}

/**
 * Kiểm tra xem thời gian rời khung chat đã quá 10 phút chưa.
 * Nếu đã quá 10 phút, nâng mốc clearedBeforeMs để xóa 1 chiều toàn bộ tin nhắn cũ phía người dùng.
 */
export function evaluateCskhAutoClear(
  userId: string,
  now = Date.now(),
): { state: CskhAutoClearState; clearedNow: boolean } {
  const prev = readCskhAutoClearState(userId);
  if (prev.leftAt !== null && now - prev.leftAt >= CSKH_AUTO_CLEAR_MS) {
    // Mốc xóa dừng đúng tại thời điểm tròn 10 phút kể từ lúc rời khung chat,
    // đảm bảo tin nhắn phản hồi mới của Quản trị viên gửi SAU mốc 10 phút vẫn hiển thị cho hội viên.
    const cutoffMs = prev.leftAt + CSKH_AUTO_CLEAR_MS;
    const next: CskhAutoClearState = {
      leftAt: null,
      clearedBeforeMs: Math.max(prev.clearedBeforeMs, cutoffMs),
    };
    writeCskhAutoClearState(userId, next);
    return { state: next, clearedNow: true };
  }
  return { state: prev, clearedNow: false };
}

/**
 * Gọi khi người dùng mở lại khung chat CSKH:
 * - Nếu đã rời quá 10 phút -> tự động xóa 1 chiều toàn bộ tin cũ phía người dùng.
 * - Nếu quay lại trong vòng 10 phút -> hủy bộ đếm rời đi và giữ nguyên cuộc trò chuyện.
 */
export function markUserEnteredCskh(
  userId: string,
  now = Date.now(),
): { state: CskhAutoClearState; clearedNow: boolean } {
  const evaluated = evaluateCskhAutoClear(userId, now);
  if (evaluated.clearedNow) {
    return evaluated;
  }
  if (evaluated.state.leftAt !== null) {
    const next: CskhAutoClearState = {
      leftAt: null,
      clearedBeforeMs: evaluated.state.clearedBeforeMs,
    };
    writeCskhAutoClearState(userId, next);
    return { state: next, clearedNow: false };
  }
  return evaluated;
}
