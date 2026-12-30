/**
 * Tiện ích chuẩn hóa ID và tính trạng thái trực tuyến của hội viên (không phụ thuộc Firebase).
 */

export const USER_PRESENCE_TIMEOUT_MS = 155_000;

export function sanitizeId(raw: string, fallbackPrefix = 'id'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned.length > 0 ? cleaned : `${fallbackPrefix}_${Date.now()}`;
}

export function isUserCurrentlyOnline(
  user:
    | {
        isOnline?: boolean;
        lastActiveAt?: number | null;
        accountLocked?: boolean;
      }
    | null
    | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!user || user.accountLocked) return false;
  if (user.isOnline !== true) return false;
  if (typeof user.lastActiveAt !== 'number' || !Number.isFinite(user.lastActiveAt)) {
    return false;
  }
  return nowMs - user.lastActiveAt <= USER_PRESENCE_TIMEOUT_MS;
}
