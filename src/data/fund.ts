import type { InvestmentBrand } from '../types';

export type FundTimeframe = '1T' | '3T' | '6T' | '1N';

export interface FundNavPoint {
  label: string;
  dateText: string;
  navPerUnit: number;
  growthPct: number;
  note: string;
}

export interface FundPillarAllocation {
  id: string;
  name: string;
  shortName: string;
  weightPct: number;
  targetYield: string;
  color: string;
  role: string;
  summary: string;
  targetBrand?: Exclude<InvestmentBrand, 'Quỹ VinGroup'>;
}

export interface FundFaqItem {
  id: string;
  question: string;
  answer: string;
}

export const FUND_HEADLINE = {
  entityName: 'QUỸ ĐẦU TƯ PHÁT TRIỂN HỆ SINH THÁI VINGROUP',
  fundCode: 'VGF-ECOSYSTEM',
  navPerUnit: 114_820,
  ytdGrowthText: '+14,82%',
  totalAumText: '28.500 tỷ VNĐ',
  custodianBank: 'Ngân hàng TMCP Kỹ thương Việt Nam (Techcombank)',
  settlementWindow: 'Thanh toán VNĐ 1:1 khi đáo hạn',
};

export const FUND_NAV_SERIES: Record<FundTimeframe, FundNavPoint[]> = {
  '1T': [
    {
      label: 'T1',
      dateText: '01/12/2026',
      navPerUnit: 111_450,
      growthPct: 0.92,
      note: 'Giải ngân bổ sung vào cụm trạm sạc V-Green miền Nam',
    },
    {
      label: 'T2',
      dateText: '08/12/2026',
      navPerUnit: 112_380,
      growthPct: 1.76,
      note: 'Dòng tiền cho thuê & vận hành đô thị Vinhomes vượt kế hoạch',
    },
    {
      label: 'T3',
      dateText: '15/12/2026',
      navPerUnit: 113_610,
      growthPct: 2.88,
      note: 'Công suất khai thác Vinpearl mùa lễ hội đạt 89%',
    },
    {
      label: 'Hiện tại',
      dateText: '25/12/2026',
      navPerUnit: 114_820,
      growthPct: 3.97,
      note: 'Định giá NAV/CCQ cập nhật phiên đối soát mới nhất',
    },
  ],
  '3T': [
    {
      label: 'T10',
      dateText: '01/10/2026',
      navPerUnit: 108_240,
      growthPct: 2.15,
      note: 'Mở rộng rổ tài sản bảo toàn thanh khoản ngắn hạn',
    },
    {
      label: 'Đầu T11',
      dateText: '01/11/2026',
      navPerUnit: 110_190,
      growthPct: 3.98,
      note: 'Tăng tỷ trọng Hạ tầng Xanh & giao thông điện hóa',
    },
    {
      label: 'Cuối T11',
      dateText: '20/11/2026',
      navPerUnit: 111_980,
      growthPct: 5.67,
      note: 'Ghi nhận cổ tức đợt 4 từ nhóm dự án đại đô thị',
    },
    {
      label: 'Giữa T12',
      dateText: '12/12/2026',
      navPerUnit: 113_450,
      growthPct: 7.06,
      note: 'Tối ưu danh mục cho kỳ đáo hạn cuối năm 2026',
    },
    {
      label: 'Hiện tại',
      dateText: '25/12/2026',
      navPerUnit: 114_820,
      growthPct: 8.35,
      note: 'Tăng trưởng ổn định +8,35% trong 3 tháng gần nhất',
    },
  ],
  '6T': [
    {
      label: 'T07',
      dateText: '01/07/2026',
      navPerUnit: 104_120,
      growthPct: 1.85,
      note: 'Khởi động rổ quỹ mở liên kết 3 trụ cột hệ sinh thái',
    },
    {
      label: 'T08',
      dateText: '01/08/2026',
      navPerUnit: 105_780,
      growthPct: 3.47,
      note: 'Mùa cao điểm du lịch nghỉ dưỡng Vinpearl toàn quốc',
    },
    {
      label: 'T09',
      dateText: '01/09/2026',
      navPerUnit: 107_640,
      growthPct: 5.29,
      note: 'Tăng trưởng doanh thu sản xuất pin & xe điện Hải Phòng',
    },
    {
      label: 'T10',
      dateText: '01/10/2026',
      navPerUnit: 109_510,
      growthPct: 7.12,
      note: 'Hoàn tất bàn giao phân khu thương mại Vinhomes',
    },
    {
      label: 'T11',
      dateText: '01/11/2026',
      navPerUnit: 112_150,
      growthPct: 9.70,
      note: 'Tái đầu tư lợi tức vào hạ tầng năng lượng sạch',
    },
    {
      label: 'T12',
      dateText: '25/12/2026',
      navPerUnit: 114_820,
      growthPct: 12.31,
      note: 'NAV đạt mốc 114.820 đ/CCQ, tăng +12,31% nửa cuối năm',
    },
  ],
  '1N': [
    {
      label: 'Q1/26',
      dateText: '31/03/2026',
      navPerUnit: 101_450,
      growthPct: 1.45,
      note: 'Thành lập quỹ đầu tư hệ sinh thái VinGroup chuẩn VNĐ 1:1',
    },
    {
      label: 'Q2/26',
      dateText: '30/06/2026',
      navPerUnit: 104_890,
      growthPct: 4.89,
      note: 'Mở rộng thanh khoản qua 150.000 cổng sạc V-Green',
    },
    {
      label: 'Q3/26',
      dateText: '30/09/2026',
      navPerUnit: 108_960,
      growthPct: 8.96,
      note: 'Bổ sung dự án siêu đô thị lấn biển & vịnh kỳ quan',
    },
    {
      label: 'T11/26',
      dateText: '30/11/2026',
      navPerUnit: 112_340,
      growthPct: 12.34,
      note: 'Kỷ lục thanh khoản & đối soát tự động 100% hợp đồng',
    },
    {
      label: 'Hiện tại',
      dateText: '25/12/2026',
      navPerUnit: 114_820,
      growthPct: 14.82,
      note: 'Hiệu suất lũy kế năm 2026 đạt +14,82%',
    },
  ],
};

export const FUND_PILLAR_ALLOCATIONS: FundPillarAllocation[] = [
  {
    id: 'pillar-vinhomes',
    name: 'Đô thị Thông minh Vinhomes',
    shortName: 'Vinhomes',
    weightPct: 42,
    targetYield: '4,2% – 6,8% / kỳ',
    color: '#083a56',
    role: 'Tài sản nền tảng & Bảo chứng dòng tiền',
    summary:
      'Phân bổ vào các đại đô thị trọng điểm Hà Nội, Hạ Long Xanh và Cần Giờ, tạo neo giá trị bền vững cho chứng chỉ quỹ.',
    targetBrand: 'Vinhomes',
  },
  {
    id: 'pillar-vinfast',
    name: 'Xe điện & Hạ tầng Xanh VinFast',
    shortName: 'VinFast & V-Green',
    weightPct: 31,
    targetYield: '5,0% – 6,5% / kỳ',
    color: '#077d8e',
    role: 'Động lực tăng trưởng ESG',
    summary:
      'Đầu tư mở rộng mạng lưới trạm sạc nhanh V-Green toàn quốc và tổ hợp pin LFP hiệu suất cao tại Hải Phòng.',
    targetBrand: 'VinFast',
  },
  {
    id: 'pillar-vinpearl',
    name: 'Nghỉ dưỡng & Giải trí Vinpearl',
    shortName: 'Vinpearl',
    weightPct: 19,
    targetYield: '4,8% – 5,4% / kỳ',
    color: '#0bb8c4',
    role: 'Dòng tiền dịch vụ định kỳ',
    summary:
      'Khai thác doanh thu vận hành quần thể resort 5 sao tại Phú Quốc United Center và vịnh Nha Trang.',
    targetBrand: 'Vinpearl',
  },
  {
    id: 'pillar-treasury',
    name: 'Dự phòng Thanh khoản & Trái phiếu',
    shortName: 'Thanh khoản T+0',
    weightPct: 8,
    targetYield: '4,4% / kỳ',
    color: '#64748b',
    role: 'Đệm thanh khoản & An toàn tất toán',
    summary:
      'Duy trì tỷ lệ tiền mặt và công cụ thị trường tiền tệ nhằm đảm bảo chi trả gốc và lợi nhuận đúng hạn 100%.',
  },
];

export const FUND_FAQS: FundFaqItem[] = [
  {
    id: 'faq-1',
    question: 'Quỹ VinGroup khác gì so với đầu tư từng dự án riêng lẻ?',
    answer:
      'Khi góp vốn vào Quỹ VinGroup, nguồn vốn của bạn được phân bổ tự động theo tỷ trọng chuẩn hóa vào cả Vinhomes, VinFast, Vinpearl và quỹ dự phòng thanh khoản, giúp giảm thiểu rủi ro tập trung nhưng vẫn giữ lợi suất ổn định theo từng kỳ hạn.',
  },
  {
    id: 'faq-2',
    question: 'Tiền gốc và lợi nhuận khi đáo hạn được tất toán như thế nào?',
    answer:
      'Toàn bộ hợp đồng điện tử thuộc Quỹ VinGroup đều quy ước trực tiếp bằng VNĐ theo tỷ lệ 1:1. Đến ngày đáo hạn, Quản trị viên thực hiện lệnh tất toán để hệ thống cộng thẳng gốc + lợi nhuận dự kiến vào số dư VNĐ của bạn và lưu biên nhận tại mục Hợp đồng dự án.',
  },
  {
    id: 'faq-3',
    question: 'Có cần xác minh KYC trước khi góp vốn hay rút tiền không?',
    answer:
      'Bạn có thể xem danh mục, mô phỏng lợi nhuận và ký hợp đồng bất cứ lúc nào. Để thực hiện lệnh rút tiền VNĐ về tài khoản ngân hàng liên kết, hệ thống yêu cầu tài khoản đã hoàn tất định danh CCCD 2 mặt và xác thực mã PIN 6 số.',
  },
  {
    id: 'faq-4',
    question: 'Tôi có thể theo dõi hợp đồng Quỹ VinGroup đã ký ở đâu?',
    answer:
      'Ngay sau khi ký chữ ký điện tử thành công, hợp đồng được hiển thị trong mục "Hợp đồng của tôi tại Quỹ" ở cuối trang này và đồng bộ đầy đủ tại trang Cá nhân → Hợp đồng dự án.',
  },
];
