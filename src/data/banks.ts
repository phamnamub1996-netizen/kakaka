export interface VietnamBank {
  id: string;
  shortName: string;
  fullName: string;
  code: string;
  bin?: string;
  logoUrl?: string;
  roundLogoUrl?: string;
  primary: string;
  accent: string;
  textColor?: string;
  popular?: boolean;
  shape: 'leaf' | 'diamond' | 'wave' | 'star' | 'bars' | 'triangle' | 'circle' | 'shield' | 'hex' | 'grid';
}

export const VIETNAM_BANKS: VietnamBank[] = [
  {
    id: 'vcb',
    shortName: 'Vietcombank',
    fullName: 'Ngân hàng TMCP Ngoại thương Việt Nam',
    code: 'VCB',
    primary: '#00703C',
    accent: '#7EC13D',
    popular: true,
    shape: 'leaf',
  },
  {
    id: 'bidv',
    shortName: 'BIDV',
    fullName: 'Ngân hàng TMCP Đầu tư và Phát triển Việt Nam',
    code: 'BID',
    primary: '#005B52',
    accent: '#F4B41A',
    popular: true,
    shape: 'star',
  },
  {
    id: 'ctg',
    shortName: 'VietinBank',
    fullName: 'Ngân hàng TMCP Công thương Việt Nam',
    code: 'CTG',
    primary: '#00599C',
    accent: '#E31837',
    popular: true,
    shape: 'circle',
  },
  {
    id: 'vba',
    shortName: 'Agribank',
    fullName: 'Ngân hàng Nông nghiệp và Phát triển Nông thôn',
    code: 'VBA',
    primary: '#AE1C3F',
    accent: '#F5C400',
    popular: true,
    shape: 'grid',
  },
  {
    id: 'tcb',
    shortName: 'Techcombank',
    fullName: 'Ngân hàng TMCP Kỹ thương Việt Nam',
    code: 'TCB',
    primary: '#D71920',
    accent: '#FFFFFF',
    popular: true,
    shape: 'diamond',
  },
  {
    id: 'mbb',
    shortName: 'MB Bank',
    fullName: 'Ngân hàng TMCP Quân đội',
    code: 'MB',
    primary: '#141ED2',
    accent: '#E31837',
    popular: true,
    shape: 'star',
  },
  {
    id: 'acb',
    shortName: 'ACB',
    fullName: 'Ngân hàng TMCP Á Châu',
    code: 'ACB',
    primary: '#005BAA',
    accent: '#38BDF8',
    popular: true,
    shape: 'wave',
  },
  {
    id: 'vpb',
    shortName: 'VPBank',
    fullName: 'Ngân hàng TMCP Việt Nam Thịnh Vượng',
    code: 'VPB',
    primary: '#009E49',
    accent: '#ED1C24',
    popular: true,
    shape: 'leaf',
  },
  {
    id: 'tpb',
    shortName: 'TPBank',
    fullName: 'Ngân hàng TMCP Tiên Phong',
    code: 'TPB',
    primary: '#662D91',
    accent: '#F58220',
    shape: 'triangle',
  },
  {
    id: 'stb',
    shortName: 'Sacombank',
    fullName: 'Ngân hàng TMCP Sài Gòn Thương Tín',
    code: 'STB',
    primary: '#004B9B',
    accent: '#F26522',
    shape: 'bars',
  },
  {
    id: 'hdb',
    shortName: 'HDBank',
    fullName: 'Ngân hàng TMCP Phát triển TP.HCM',
    code: 'HDB',
    primary: '#C8102E',
    accent: '#FDB913',
    shape: 'shield',
  },
  {
    id: 'vib',
    shortName: 'VIB',
    fullName: 'Ngân hàng TMCP Quốc tế Việt Nam',
    code: 'VIB',
    primary: '#0066B3',
    accent: '#F7941D',
    shape: 'hex',
  },
  {
    id: 'shb',
    shortName: 'SHB',
    fullName: 'Ngân hàng TMCP Sài Gòn - Hà Nội',
    code: 'SHB',
    primary: '#E85D04',
    accent: '#FFFFFF',
    shape: 'bars',
  },
  {
    id: 'msb',
    shortName: 'MSB',
    fullName: 'Ngân hàng TMCP Hàng hải Việt Nam',
    code: 'MSB',
    primary: '#DC2626',
    accent: '#F97316',
    shape: 'wave',
  },
  {
    id: 'ocb',
    shortName: 'OCB',
    fullName: 'Ngân hàng TMCP Phương Đông',
    code: 'OCB',
    primary: '#007E41',
    accent: '#F7B500',
    shape: 'circle',
  },
  {
    id: 'ssb',
    shortName: 'SeABank',
    fullName: 'Ngân hàng TMCP Đông Nam Á',
    code: 'SEA',
    primary: '#B91C1C',
    accent: '#FFFFFF',
    shape: 'shield',
  },
  {
    id: 'lpb',
    shortName: 'LPBank',
    fullName: 'Ngân hàng TMCP Lộc Phát Việt Nam',
    code: 'LPB',
    primary: '#6B4423',
    accent: '#F0B429',
    shape: 'hex',
  },
  {
    id: 'eib',
    shortName: 'Eximbank',
    fullName: 'Ngân hàng TMCP Xuất Nhập khẩu Việt Nam',
    code: 'EIB',
    primary: '#006EB6',
    accent: '#60A5FA',
    shape: 'diamond',
  },
  {
    id: 'nab',
    shortName: 'Nam A Bank',
    fullName: 'Ngân hàng TMCP Nam Á',
    code: 'NAB',
    primary: '#004B8D',
    accent: '#F5C400',
    shape: 'triangle',
  },
  {
    id: 'pvcb',
    shortName: 'PVcomBank',
    fullName: 'Ngân hàng TMCP Đại Chúng Việt Nam',
    code: 'PVC',
    primary: '#005A9C',
    accent: '#FDB813',
    shape: 'grid',
  },
  {
    id: 'cake',
    shortName: 'Cake by VPBank',
    fullName: 'Ngân hàng số Cake by VPBank',
    code: 'CAKE',
    primary: '#EC4899',
    accent: '#FDE047',
    shape: 'circle',
  },
  {
    id: 'timo',
    shortName: 'Timo',
    fullName: 'Ngân hàng số Timo by BVBank',
    code: 'TIMO',
    primary: '#5B21B6',
    accent: '#C4B5FD',
    shape: 'leaf',
  },
  {
    id: 'hsbc',
    shortName: 'HSBC Việt Nam',
    fullName: 'Ngân hàng TNHH MTV HSBC (Việt Nam)',
    code: 'HSBC',
    primary: '#DB0011',
    accent: '#FFFFFF',
    shape: 'hex',
  },
  {
    id: 'shbvn',
    shortName: 'Shinhan Bank',
    fullName: 'Ngân hàng TNHH MTV Shinhan Việt Nam',
    code: 'SHVN',
    primary: '#0046FF',
    accent: '#93C5FD',
    shape: 'wave',
  },
];

export const findBank = (bankId?: string, bankName?: string) => {
  if (bankId) {
    const byId = VIETNAM_BANKS.find((b) => b.id === bankId);
    if (byId) return byId;
  }
  if (bankName) {
    const normalized = bankName.toLowerCase();
    return VIETNAM_BANKS.find(
      (b) =>
        b.shortName.toLowerCase() === normalized ||
        b.code.toLowerCase() === normalized ||
        normalized.includes(b.shortName.toLowerCase()),
    );
  }
  return undefined;
};
