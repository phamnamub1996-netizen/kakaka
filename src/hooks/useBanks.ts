import { useEffect, useState } from 'react';
import { findBank, VIETNAM_BANKS, type VietnamBank } from '../data/banks';

const VIETQR_BANKS_API = 'https://api.vietqr.io/v2/banks';

const POPULAR_CODES = new Set(['VCB', 'ICB', 'BIDV', 'VBA', 'TCB', 'MB', 'ACB', 'VPB']);

interface VietQrBankItem {
  id: number;
  name: string;
  code: string;
  bin: string;
  shortName?: string;
  short_name?: string;
  logo?: string;
  logoSvg?: string;
  roundLogo?: string;
  roundLogoSvg?: string;
}

interface VietQrBanksResponse {
  code?: string;
  data?: VietQrBankItem[];
}

function mapVietQrBank(item: VietQrBankItem): VietnamBank {
  const shortName = item.shortName || item.short_name || item.code || item.name;
  const fallback =
    findBank(undefined, shortName) ??
    findBank(undefined, item.code) ??
    (item.code === 'ICB' ? findBank('ctg') : undefined);

  return {
    id: String(item.id),
    shortName,
    fullName: item.name,
    code: item.code,
    bin: item.bin,
    logoUrl: item.logoSvg || item.logo,
    roundLogoUrl: item.roundLogoSvg || item.roundLogo || item.logoSvg || item.logo,
    primary: fallback?.primary ?? '#006775',
    accent: fallback?.accent ?? '#e0f4f5',
    shape: fallback?.shape ?? 'circle',
    popular: POPULAR_CODES.has(item.code.toUpperCase()),
  };
}

let cachedBanks: VietnamBank[] | null = null;
let inflightRequest: Promise<VietnamBank[]> | null = null;

async function fetchVietQrBanks(): Promise<VietnamBank[]> {
  if (cachedBanks) return cachedBanks;
  if (inflightRequest) return inflightRequest;

  inflightRequest = fetch(VIETQR_BANKS_API)
    .then(async (response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const json = (await response.json()) as VietQrBanksResponse;
      if (!Array.isArray(json.data) || json.data.length === 0) {
        throw new Error('Invalid VietQR response');
      }
      const mapped = json.data.map(mapVietQrBank);
      // Ưu tiên nhóm ngân hàng phổ biến lên đầu danh sách.
      mapped.sort((a, b) => Number(Boolean(b.popular)) - Number(Boolean(a.popular)));
      cachedBanks = mapped;
      return mapped;
    })
    .finally(() => {
      inflightRequest = null;
    });

  return inflightRequest;
}

export function useBanks() {
  const [banks, setBanks] = useState<VietnamBank[]>(() => cachedBanks ?? VIETNAM_BANKS);
  const [loading, setLoading] = useState(!cachedBanks);
  const [fromApi, setFromApi] = useState(Boolean(cachedBanks));

  useEffect(() => {
    if (cachedBanks) return undefined;
    let cancelled = false;
    fetchVietQrBanks()
      .then((list) => {
        if (!cancelled) {
          setBanks(list);
          setFromApi(true);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const matchBank = (bankId?: string, bankName?: string, bankCode?: string) => {
    if (bankId) {
      const byId = banks.find((b) => b.id === bankId);
      if (byId) return byId;
    }
    if (bankCode) {
      const upper = bankCode.toUpperCase();
      const byCode = banks.find((b) => b.code.toUpperCase() === upper);
      if (byCode) return byCode;
    }
    if (bankName) {
      const normalized = bankName.toLowerCase();
      const byName = banks.find(
        (b) =>
          b.shortName.toLowerCase() === normalized ||
          b.code.toLowerCase() === normalized ||
          normalized.includes(b.shortName.toLowerCase()),
      );
      if (byName) return byName;
    }
    return findBank(bankId, bankName);
  };

  return { banks, loading, fromApi, matchBank };
}
