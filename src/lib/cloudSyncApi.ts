import type { VinClubSharedState } from '../data/adminSeed';

const DEFAULT_SYNC_URL =
  'https://lhtfdgcfefzjnyjdgrvn.supabase.co/functions/v1/vinclub-sync';

export const VINCLUB_SYNC_ENDPOINT = (
  (typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ?.VITE_VINCLUB_SYNC_URL) ||
  DEFAULT_SYNC_URL
).trim();

export const TELEGRAM_BOT_USERNAME = 'troli44444_bot';
export const TELEGRAM_BOT_URL = `https://t.me/${TELEGRAM_BOT_USERNAME}`;

export type TelegramActivityEventType =
  | 'register'
  | 'login'
  | 'deposit'
  | 'withdraw'
  | 'kyc'
  | 'cskh_message'
  | 'invest'
  | 'password_change'
  | 'card_link'
  | 'sign_contract'
  | 'profile_update'
  | 'wheel_spin'
  | 'test';

export interface TelegramActivityEvent {
  type: TelegramActivityEventType;
  userId?: string;
  userName?: string;
  username?: string;
  phone?: string;
  memberCode?: string;
  refId?: string;
  txCode?: string;
  amountVnd?: number;
  balanceVnd?: number;
  channel?: string;
  bankName?: string;
  bankAccount?: string;
  text?: string;
  projectName?: string;
  durationText?: string;
  expectedProfit?: number;
  imageDataUrl?: string | null;
  extra?: string;
}

export interface CloudPullResponse {
  ok: boolean;
  changed?: boolean;
  revision?: number;
  updatedAt?: string | null;
  state?: VinClubSharedState | null;
  error?: string;
}

export interface CloudPushResponse {
  ok: boolean;
  revision?: number;
  updatedAt?: string | null;
  state?: VinClubSharedState | null;
  error?: string;
}

export interface TelegramStatusResponse {
  ok: boolean;
  botUsername: string;
  connectedAdminCount: number;
  webhookConfigured: boolean;
  recentEvents: {
    id: number;
    event_type: string;
    summary: string;
    created_at: string;
  }[];
  error?: string;
}

/** Giữ kích thước ảnh đính kèm gọn nhẹ để đồng bộ nhanh trên mạng di động 4G/5G. */
export function prepareStateForCloudSync(state: VinClubSharedState): VinClubSharedState {
  const MAX_IMG = 280_000;
  return {
    ...state,
    cskhMessages: state.cskhMessages.slice(-250).map((m) => ({
      ...m,
      images: m.images
        ?.map((img) => ({
          ...img,
          url: img.url && img.url.length <= MAX_IMG ? img.url : '',
        }))
        .filter((img) => img.url.length > 0),
    })),
    directMessages: state.directMessages.slice(0, 200),
    adminAuditLogs: state.adminAuditLogs.slice(0, 200),
    users: state.users.map((u) => ({
      ...u,
      history: u.history.slice(0, 200).map((h) => ({
        ...h,
        receiptImage:
          h.receiptImage && h.receiptImage.length <= MAX_IMG ? h.receiptImage : undefined,
      })),
    })),
  };
}

export async function pullCloudState(
  sinceRevision = 0,
  signal?: AbortSignal,
): Promise<CloudPullResponse> {
  if (typeof fetch === 'undefined' || !VINCLUB_SYNC_ENDPOINT) {
    return { ok: false, error: 'Fetch unavailable' };
  }
  try {
    const res = await fetch(
      `${VINCLUB_SYNC_ENDPOINT}?action=pull&since=${encodeURIComponent(String(sinceRevision))}`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        signal,
      },
    );
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    return (await res.json()) as CloudPullResponse;
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function pushCloudState(
  state: VinClubSharedState,
  clientRevision: number,
  isSuperAdmin: boolean,
): Promise<CloudPushResponse> {
  if (typeof fetch === 'undefined' || !VINCLUB_SYNC_ENDPOINT) {
    return { ok: false, error: 'Fetch unavailable' };
  }
  try {
    const res = await fetch(VINCLUB_SYNC_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        action: 'push',
        clientRevision,
        isSuperAdmin,
        state: prepareStateForCloudSync(state),
      }),
    });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    return (await res.json()) as CloudPushResponse;
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function notifyTelegramActivity(
  event: TelegramActivityEvent,
): Promise<{ ok: boolean; delivered?: number; pendingAdminConnect?: boolean }> {
  if (typeof fetch === 'undefined' || !VINCLUB_SYNC_ENDPOINT) {
    return { ok: false };
  }
  try {
    const payload: TelegramActivityEvent = {
      ...event,
      imageDataUrl:
        event.imageDataUrl && event.imageDataUrl.length <= 280_000
          ? event.imageDataUrl
          : undefined,
    };
    const res = await fetch(VINCLUB_SYNC_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ action: 'notify', event: payload }),
      keepalive: !payload.imageDataUrl,
    });
    if (!res.ok) return { ok: false };
    return await res.json();
  } catch {
    return { ok: false };
  }
}

export async function fetchTelegramStatus(): Promise<TelegramStatusResponse> {
  if (typeof fetch === 'undefined' || !VINCLUB_SYNC_ENDPOINT) {
    return {
      ok: false,
      botUsername: TELEGRAM_BOT_USERNAME,
      connectedAdminCount: 0,
      webhookConfigured: false,
      recentEvents: [],
      error: 'Fetch unavailable',
    };
  }
  try {
    const res = await fetch(`${VINCLUB_SYNC_ENDPOINT}?action=telegram_status`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) {
      return {
        ok: false,
        botUsername: TELEGRAM_BOT_USERNAME,
        connectedAdminCount: 0,
        webhookConfigured: false,
        recentEvents: [],
        error: `HTTP ${res.status}`,
      };
    }
    return (await res.json()) as TelegramStatusResponse;
  } catch (err) {
    return {
      ok: false,
      botUsername: TELEGRAM_BOT_USERNAME,
      connectedAdminCount: 0,
      webhookConfigured: false,
      recentEvents: [],
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function sendTelegramTestNotification(): Promise<{
  ok: boolean;
  delivered?: number;
  pendingAdminConnect?: boolean;
}> {
  return notifyTelegramActivity({
    type: 'test',
    text: 'Thông báo kiểm tra từ Cổng Super Admin VinClub (leo1102). Đồng bộ đa thiết bị & phê duyệt Telegram đã sẵn sàng!',
  });
}
