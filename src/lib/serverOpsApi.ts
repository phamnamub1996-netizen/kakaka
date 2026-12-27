import { auth } from '../firebase';
import type { CardTier, DirectInboxMessage, Voucher } from '../types';

export interface ServerWheelSpinRecord {
  id: number;
  label: string;
  time: string;
  kind: 'points' | 'voucher' | 'miss';
}

export interface ServerWheelState {
  dayKey: string;
  dailyTopUpAmount: number;
  milestoneSpins: number;
  extraSpins: number;
  spinsUsed: number;
  availableSpins: number;
  history: ServerWheelSpinRecord[];
}

export interface BuyWheelSpinResponse {
  ok: true;
  points: number;
  tier: CardTier;
  wheelState: ServerWheelState;
}

export interface SpinWheelResponse {
  ok: true;
  prizeIndex: number;
  prizeId: string;
  kind: 'points' | 'voucher' | 'miss';
  amount?: number;
  points: number;
  tier: CardTier;
  vouchers: Voucher[];
  wheelState: ServerWheelState;
}

export interface AdminDeleteUserResponse {
  ok: true;
  uid: string;
  deletedSubdocs: number;
  deletedDirectMessages: number;
  deletedNotifications: number;
}

export interface AdminTxDecisionResponse {
  ok: true;
  uid: string;
  txId: string;
  status: 'completed' | 'failed';
  points: number;
  tier: CardTier;
  note: string;
  notice: DirectInboxMessage;
}

export interface AdminKycDecisionResponse {
  ok: true;
  uid: string;
  kycStatus: 'verified' | 'unverified';
  kycApprovedAt: number | null;
  kycRejectReason: string | null;
  notice: DirectInboxMessage;
}

export interface AdminUpdateTierResponse {
  ok: true;
  uid: string;
  tier: CardTier;
  tierLockedByAdmin: boolean;
  notice: DirectInboxMessage;
}

export class ServerOpsError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status = 500, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function getBearerHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new ServerOpsError('Vui lòng đăng nhập lại để thực hiện thao tác bảo mật.', 401);
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

async function requestJson<T>(url: string, init: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    data = {};
  }
  if (!res.ok || data.ok !== true) {
    const message =
      typeof data.error === 'string' && data.error.trim().length > 0
        ? data.error
        : `Lỗi máy chủ (${res.status}).`;
    const code = typeof data.code === 'string' ? data.code : undefined;
    throw new ServerOpsError(message, res.status, code);
  }
  return data as unknown as T;
}

export async function fetchServerWheelState(): Promise<ServerWheelState> {
  const headers = await getBearerHeaders();
  const res = await requestJson<{ ok: true; wheelState: ServerWheelState }>('/api/wheel/state', {
    method: 'GET',
    headers,
  });
  return res.wheelState;
}

export async function buyServerWheelSpin(): Promise<BuyWheelSpinResponse> {
  const headers = await getBearerHeaders();
  return requestJson<BuyWheelSpinResponse>('/api/wheel/buy-spin', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
}

export async function spinServerWheel(): Promise<SpinWheelResponse> {
  const headers = await getBearerHeaders();
  return requestJson<SpinWheelResponse>('/api/wheel/spin', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
}

export async function deleteUserViaServer(uid: string): Promise<AdminDeleteUserResponse> {
  const headers = await getBearerHeaders();
  return requestJson<AdminDeleteUserResponse>(
    `/api/admin/users/${encodeURIComponent(uid)}/delete`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    },
  );
}

export async function approvePointRequestViaServer(
  uid: string,
  txId: string,
): Promise<AdminTxDecisionResponse> {
  const headers = await getBearerHeaders();
  return requestJson<AdminTxDecisionResponse>(
    `/api/admin/transactions/${encodeURIComponent(uid)}/${encodeURIComponent(txId)}/approve`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    },
  );
}

export async function rejectPointRequestViaServer(
  uid: string,
  txId: string,
  reason?: string,
): Promise<AdminTxDecisionResponse> {
  const headers = await getBearerHeaders();
  return requestJson<AdminTxDecisionResponse>(
    `/api/admin/transactions/${encodeURIComponent(uid)}/${encodeURIComponent(txId)}/reject`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({ reason }),
    },
  );
}

export async function approveKycViaServer(uid: string): Promise<AdminKycDecisionResponse> {
  const headers = await getBearerHeaders();
  return requestJson<AdminKycDecisionResponse>(
    `/api/admin/kyc/${encodeURIComponent(uid)}/approve`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    },
  );
}

export async function rejectKycViaServer(
  uid: string,
  reason?: string,
): Promise<AdminKycDecisionResponse> {
  const headers = await getBearerHeaders();
  return requestJson<AdminKycDecisionResponse>(
    `/api/admin/kyc/${encodeURIComponent(uid)}/reject`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({ reason }),
    },
  );
}

export async function updateUserTierViaServer(
  uid: string,
  tier: CardTier | 'auto',
): Promise<AdminUpdateTierResponse> {
  const headers = await getBearerHeaders();
  return requestJson<AdminUpdateTierResponse>(
    `/api/admin/users/${encodeURIComponent(uid)}/tier`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({ tier }),
    },
  );
}
