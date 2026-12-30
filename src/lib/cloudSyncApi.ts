import type { VinClubSharedState } from '../data/adminSeed';

const DEFAULT_SYNC_URL =
  'https://lhtfdgcfefzjnyjdgrvn.supabase.co/functions/v1/vinclub-sync';

export const VINCLUB_SYNC_ENDPOINT = (
  (typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ?.VITE_VINCLUB_SYNC_URL) ||
  DEFAULT_SYNC_URL
).trim();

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

export interface CloudStatusResponse {
  ok: boolean;
  revision?: number;
  updatedAt?: string | null;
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

export async function fetchCloudStatus(): Promise<CloudStatusResponse> {
  if (typeof fetch === 'undefined' || !VINCLUB_SYNC_ENDPOINT) {
    return { ok: false, error: 'Fetch unavailable' };
  }
  try {
    const res = await fetch(`${VINCLUB_SYNC_ENDPOINT}?action=pull&since=0`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const data = (await res.json()) as CloudPullResponse;
    return {
      ok: data.ok,
      revision: data.revision,
      updatedAt: data.updatedAt,
      error: data.error,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}
