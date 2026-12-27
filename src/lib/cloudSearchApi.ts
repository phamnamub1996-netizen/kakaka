import { auth } from '../firebase';

export type CloudSearchCategory = 'feature' | 'project' | 'news' | 'utility';

export interface CloudSearchItem {
  id: number;
  itemKey: string;
  category: CloudSearchCategory;
  label: string;
  subtitle: string;
  keywords: string;
  action: string;
  targetBrand: string | null;
  badge: string | null;
  hitCount: number;
  sortOrder: number;
}

export interface CloudSearchHistoryEntry {
  id: number;
  query: string;
  selectedItemKey: string | null;
  selectedLabel: string | null;
  selectedAction: string | null;
  createdAt: string;
}

export interface CloudSearchResponse {
  items: CloudSearchItem[];
  recentHistory: CloudSearchHistoryEntry[];
  popularItems: CloudSearchItem[];
}

export interface ProjectCatalogSyncPayload {
  id: string;
  name: string;
  brand?: string;
  location?: string;
  scaleText?: string;
  subtitle?: string;
  rateLabel?: string;
  profitRateNum?: number;
  durationText?: string;
  durationMinutes?: number;
  minAmountLabel?: string;
  minInvestmentRaw?: number;
  maxInvestmentRaw?: number;
  progressPercent?: number;
  isOpen?: boolean;
}

async function getAuthHeaders(): Promise<Record<string, string> | null> {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    const token = await user.getIdToken();
    if (!token) return null;
    return {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };
  } catch {
    return null;
  }
}

export async function fetchCloudUnifiedSearch(params: {
  query: string;
  category?: string;
  limit?: number;
  signal?: AbortSignal;
}): Promise<CloudSearchResponse | null> {
  const headers = await getAuthHeaders();
  if (!headers) return null;

  const qs = new URLSearchParams();
  if (params.query.trim()) qs.set('q', params.query.trim());
  if (params.category && params.category !== 'all') qs.set('category', params.category);
  if (params.limit) qs.set('limit', String(params.limit));

  const res = await fetch(`/api/search?${qs.toString()}`, {
    method: 'GET',
    headers,
    signal: params.signal,
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    ok?: boolean;
    items?: CloudSearchItem[];
    recentHistory?: CloudSearchHistoryEntry[];
    popularItems?: CloudSearchItem[];
  };
  if (!data?.ok) return null;
  return {
    items: Array.isArray(data.items) ? data.items : [],
    recentHistory: Array.isArray(data.recentHistory) ? data.recentHistory : [],
    popularItems: Array.isArray(data.popularItems) ? data.popularItems : [],
  };
}

export async function recordCloudSearchHistory(payload: {
  query: string;
  selectedItemKey?: string;
  selectedLabel?: string;
  selectedAction?: string;
}): Promise<CloudSearchHistoryEntry | null> {
  const headers = await getAuthHeaders();
  if (!headers) return null;

  try {
    const res = await fetch('/api/search/history', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok?: boolean; entry?: CloudSearchHistoryEntry | null };
    return data?.ok ? (data.entry ?? null) : null;
  } catch {
    return null;
  }
}

export async function deleteCloudSearchHistoryItem(historyId: number): Promise<boolean> {
  const headers = await getAuthHeaders();
  if (!headers) return false;

  try {
    const res = await fetch(`/api/search/history/${historyId}`, {
      method: 'DELETE',
      headers,
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { ok?: boolean; deleted?: boolean };
    return Boolean(data?.ok && data?.deleted);
  } catch {
    return false;
  }
}

export async function clearCloudSearchHistory(): Promise<boolean> {
  const headers = await getAuthHeaders();
  if (!headers) return false;

  try {
    const res = await fetch('/api/search/history', {
      method: 'DELETE',
      headers,
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { ok?: boolean };
    return Boolean(data?.ok);
  } catch {
    return false;
  }
}

export async function syncCloudSearchProjects(
  projects: ProjectCatalogSyncPayload[],
): Promise<boolean> {
  if (!projects.length) return false;
  const headers = await getAuthHeaders();
  if (!headers) return false;

  try {
    const res = await fetch('/api/search/sync', {
      method: 'POST',
      headers,
      body: JSON.stringify({ projects }),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { ok?: boolean };
    return Boolean(data?.ok);
  } catch {
    return false;
  }
}
