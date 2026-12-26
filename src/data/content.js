import iconVinpearl from '../assets/icons/vinpearl.webp';
import iconVinhomes from '../assets/icons/vinhomes.webp';
import iconVinfast from '../assets/icons/vinfast.webp';

// Tài khoản đang đăng nhập, dùng chung cho mọi trang.
export const member = {
  name: 'NGUYỄN THÀNH NAM',
  avatarUrl: null, // Có URL thì hiện ảnh, không có thì hiện chữ cái đầu của tên.
  tier: 'member', // Tự động tính theo số dư VNĐ: Member / Gold / Platinum / Diamond
  memberCode: 'VC-99885566',
  points: 12_850_000, // Số dư VNĐ ban đầu
  unread: '0',
};

export const heroSlides = [
  {
    id: 'vinclub-360',
    src: '/assets/banners/hero-banner-1.png',
    alt: 'VinClub Đặc quyền 360° — Trọn vẹn trải nghiệm, kết nối hệ sinh thái',
    objectPosition: 'object-[center_20%]',
  },
  {
    id: 'vinclub-connect',
    src: '/assets/banners/hero-banner-2.png',
    alt: 'VinClub Kết nối nhà đầu tư — Gắn kết thân thiết, đồng hành bền vững',
    objectPosition: 'object-[center_25%]',
  },
  {
    id: 'vinclub-ecosystem',
    src: '/assets/banners/hero-banner-3.png',
    alt: 'VinClub Tâm điểm kết nối đầu tư — Hệ sinh thái đặc quyền Vingroup',
    objectPosition: 'object-center',
  },
];

// Mỗi mục dùng icon (lucide) hoặc image (ảnh thương hiệu).
export const features = [
  {
    id: 'uu-dai',
    label: 'Ưu đãi đặc quyền',
    image: '/assets/aistudio/IMG_1851_dd471175.jpeg',
    imageCrop: { width: '145%', height: '145%', left: '-22.5%', top: '-12.2%' },
  },
  { id: 'vinhomes', label: 'Vinhomes', image: iconVinhomes },
  { id: 'vinpearl', label: 'Vinpearl', image: iconVinpearl },
  { id: 'vinfast', label: 'VinFast', image: iconVinfast },
  {
    id: 'cam-nang',
    label: 'Cẩm nang',
    image: '/assets/aistudio/0600CF79-B7CB-480C-90CB-2B5F66A94FB7_07f0bf6b.png',
    imageCrop: { width: '145%', height: '145%', left: '-22.5%', top: '-12.2%' },
  },
  {
    id: 'vong-quay',
    label: 'Vòng quay may mắn',
    image: '/assets/aistudio/IMG_1849_72e40677.jpeg',
    imageCrop: { width: '145%', height: '145%', left: '-22.5%', top: '-12.2%' },
  },
  {
    id: 'du-an',
    label: 'Quỹ Vingroup',
    image: '/assets/aistudio/2DAD7507-8626-4F27-8E47-9FE4D9073012_24ace5e4.png',
    imageCrop: { width: '143%', height: '143%', left: '-21.5%', top: '-21.5%' },
  },
  {
    id: 've-chung-toi',
    label: 'Về chúng tôi',
    image: '/assets/aistudio/IMG_1850_f309f733.jpeg',
    imageCrop: { width: '145%', height: '145%', left: '-22.5%', top: '-22.5%' },
  },
];

export const newsCategories = [
  { id: 'all', label: 'Tất cả' },
  { id: 'tech', label: 'Công nghệ & Xe điện' },
  { id: 'property', label: 'BĐS & Nghỉ dưỡng' },
  { id: 'group', label: 'Tập đoàn' },
  { id: 'community', label: 'Y tế & Cộng đồng' },
];

export const news = [
  {
    id: 'vgreen-sieu-tram-sac-83',
    category: 'tech',
    categoryLabel: 'Công nghệ & Xe điện',
    badge: 'Tiêu điểm',
    featured: true,
    title: 'V-Green đồng loạt khai trương 10 siêu trạm sạc đầu tiên, hướng tới 83 trạm trước Tết Nguyên đán',
    source: 'vingroup.net · CafeF',
    date: '25/12/2026',
    readTime: '3 phút đọc',
    image: '/assets/news/vgreen-charging.webp',
    imageCaption: 'Mô hình siêu trạm sạc xanh tích hợp năng lượng tái tạo và lưu trữ BESS của V-Green.',
    targetBrand: 'VinFast',
    summary:
      'V-Green chính thức vận hành 10 siêu trạm sạc quy mô lớn đầu tiên trên toàn quốc, mở màn kế hoạch hoàn thiện 83 siêu trạm sạc trước Tết Đinh Mùi 2027 và 99 siêu trạm trải dài 34 tỉnh, thành.',
    highlights: [
      'Mỗi siêu trạm có diện tích tới 7.000 m², phục vụ đồng thời khoảng 100 ô tô điện.',
      'Khoảng cách giữa các trạm dọc trục huyết mạch chỉ từ 50 km, dễ dàng tra cứu trực tuyến.',
      'Ứng dụng điện mặt trời, điện gió kết hợp hệ thống lưu trữ năng lượng BESS không phát thải.',
    ],
    content: [
      'Ngày 25/12/2026, Công ty Cổ phần Phát triển Trạm sạc toàn cầu V-Green đồng loạt khai trương 10 siêu trạm sạc ô tô điện đầu tiên tại 10 tỉnh, thành phố trọng điểm, đánh dấu bước tăng tốc mạnh mẽ trong hạ tầng giao thông xanh tại Việt Nam.',
      'Các siêu trạm sạc V-Green được quy hoạch theo chuẩn xanh thế hệ mới, sử dụng nguồn điện sạch từ năng lượng tái tạo như điện mặt trời, điện gió kết hợp hệ thống lưu trữ năng lượng (BESS), đảm bảo chu trình nạp điện thân thiện với môi trường.',
      'Theo lộ trình, V-Green sẽ đưa tổng cộng 83 siêu trạm sạc vào vận hành ngay trước Tết Nguyên đán Đinh Mùi 2027 và hoàn thiện đầy đủ 99 siêu trạm trên toàn quốc sau Tết. Mạng lưới phủ khắp 34 tỉnh, thành với cự ly thuận tiện chỉ từ 50 km, giúp chủ xe điện VinFast và hội viên VinClub an tâm trên mọi hành trình xuyên Việt.',
    ],
  },
  {
    id: 'vinhomes-sales-gallery-hcm',
    category: 'property',
    categoryLabel: 'BĐS & Nghỉ dưỡng',
    badge: 'Mới nhất',
    title: 'Khai trương Trung tâm Vinhomes Sales Gallery hơn 21.000 m² lớn nhất khu vực phía Nam',
    source: 'vingroup.net · 24HMoney',
    date: '24/12/2026',
    readTime: '3 phút đọc',
    image: '/assets/news/vinhomes-gallery.webp',
    imageCaption: 'Không gian trưng bày sa bàn siêu đô thị hiện đại tại Vinhomes Sales Gallery TP.HCM.',
    targetBrand: 'Vinhomes',
    summary:
      'Tọa lạc tại trung tâm đường 3 Tháng 2 (TP.HCM), Vinhomes Sales Gallery quy mô hơn 21.000 m² gồm 3 tầng trải nghiệm bất động sản thế hệ mới, quy tụ loạt siêu đô thị biểu tượng của Vinhomes.',
    highlights: [
      'Tổng diện tích sàn hơn 21.000 m² chia thành 3 tầng trưng bày, tư vấn và triển lãm chuẩn sống.',
      'Tầng 1 giới thiệu bộ sưu tập siêu đô thị: Vinhomes Green Paradise, Sài Gòn Park, Hải Vân Bay.',
      'Đánh dấu hành trình gần 20 năm phát triển và hơn 10 năm hiện diện tại thị trường phía Nam.',
    ],
    content: [
      'Ngày 24/12/2026 tại TP.HCM, Công ty Cổ phần Vinhomes chính thức khai trương Trung tâm bán hàng Vinhomes Sales Gallery lớn nhất khu vực phía Nam trên mặt tiền đường 3 Tháng 2 với tổng diện tích sàn hơn 21.000 m².',
      'Công trình được thiết kế theo mô hình trung tâm trải nghiệm và giao dịch bất động sản thế hệ mới gồm 3 tầng chuyên biệt: tầng 1 trưng bày sa bàn các đại đô thị và siêu đô thị tiêu biểu như Vinhomes Green Paradise, Vinhomes Sài Gòn Park, Vinhomes Hải Vân Bay; tầng 2 dành cho tư vấn và giao dịch chuyên sâu; tầng 3 tái hiện hành trình kiến tạo chuẩn sống đẳng cấp suốt gần hai thập kỷ.',
      'Sự ra mắt của Vinhomes Sales Gallery giúp khách hàng và nhà đầu tư khu vực phía Nam tiếp cận trực quan các cơ hội an cư, đầu tư bền vững cũng như tận hưởng hệ sinh thái đặc quyền dành riêng cho hội viên VinClub.',
    ],
  },
  {
    id: 'green-sm-ha-noi-metro',
    category: 'tech',
    categoryLabel: 'Công nghệ & Xe điện',
    badge: 'Mới nhất',
    title: 'Green SM hợp tác Hà Nội Metro: Đặt xe điện liền mạch ngay trên ứng dụng đi tàu',
    source: 'vingroup.net',
    date: '25/12/2026',
    readTime: '2 phút đọc',
    image: '/assets/news/greensm-metro.webp',
    imageCaption: 'Kết nối hành trình đường sắt đô thị Hà Nội Metro cùng dịch vụ taxi thuần điện Green SM.',
    targetBrand: 'VinFast',
    summary:
      'Hành khách đi tàu điện đô thị tại Thủ đô có thể đặt xe thuần điện Green SM ngay trên ứng dụng Hà Nội Metro, hoàn thiện trải nghiệm di chuyển xanh chặng đầu – chặng cuối không phát thải.',
    highlights: [
      'Tích hợp đặt xe điện trực tiếp trên ứng dụng đi tàu Hà Nội Metro, tối ưu thời gian trung chuyển.',
      'Góp phần giảm ùn tắc giao thông đô thị và hiện thực hóa mục tiêu Net Zero 2050 của Việt Nam.',
      'Khẳng định vị thế hãng di chuyển thuần điện hàng đầu của GSM hiện đã có mặt tại 10 quốc gia.',
    ],
    content: [
      'Ngày 25/12/2026, thương hiệu di chuyển thuần điện Green SM (thuộc Công ty Cổ phần Di chuyển Xanh và Thông minh GSM) chính thức công bố hợp tác chiến lược với Công ty TNHH MTV Đường sắt Hà Nội (Hà Nội Metro).',
      'Thông qua tích hợp công nghệ đồng bộ, hành khách sử dụng đường sắt đô thị có thể dễ dàng đặt xe ô tô điện hoặc xe máy điện Green SM ngay trên ứng dụng đi tàu để kết nối chặng đầu và chặng cuối tới nhà ga một cách thuận tiện, văn minh.',
      'Sáng kiến này không chỉ nâng cao chất lượng giao thông công cộng tại Thủ đô mà còn lan tỏa lối sống di chuyển xanh, không khói bụi, góp phần thiết thực vào cam kết phát thải ròng bằng 0 (Net Zero) vào năm 2050 của Việt Nam.',
    ],
  },
  {
    id: 'vinpearl-tuyen-quang-jtown',
    category: 'property',
    categoryLabel: 'BĐS & Nghỉ dưỡng',
    badge: 'Nghỉ dưỡng',
    title: 'Khai trương quần thể khoáng nóng Vinpearl Tuyên Quang & khu phố thương mại J-Town',
    source: 'vingroup.net',
    date: '19/12/2026',
    readTime: '3 phút đọc',
    image: '/assets/news/vinpearl-onsen.webp',
    imageCaption: 'Quần thể nghỉ dưỡng khoáng nóng chuẩn Nhật Bản và phố thương mại J-Town tại Mỹ Lâm.',
    targetBrand: 'Vinpearl',
    summary:
      'Quần thể du lịch nghỉ dưỡng khoáng nóng cao cấp Vinpearl Tuyên Quang, khu phố thương mại J-Town tại Vinhomes Mỹ Lâm và cơ sở đầu tiên của cộng đồng hưu trí Vin New Horizon chính thức ra mắt.',
    highlights: [
      'Tổ hợp nghỉ dưỡng khoáng nóng thiên nhiên kết hợp khu phố thương mại J-Town phong cách Nhật Bản.',
      'Ra mắt cơ sở đầu tiên của Vin New Horizon quy mô khoảng 240 phòng theo mô hình CCRC chuẩn Mỹ.',
      'Kết hợp dịch vụ 5 sao Vinpearl, năng lực y khoa Vinmec và hệ sinh thái tri thức VinUniversity.',
    ],
    content: [
      'Ngày 19/12/2026, Tập đoàn Vingroup chính thức khai trương Quần thể du lịch nghỉ dưỡng khoáng nóng cao cấp Vinpearl Tuyên Quang cùng khu phố thương mại J-Town tại Vinhomes Mỹ Lâm, mở ra điểm đến du lịch chăm sóc sức khỏe đẳng cấp bậc nhất khu vực phía Bắc.',
      'Điểm nhấn đặc biệt của sự kiện là sự ra mắt cơ sở đầu tiên thuộc thương hiệu Vin New Horizon — mô hình cộng đồng hưu trí chăm sóc liên tục (CCRC) tích hợp 4 cấp độ từ sống độc lập, hỗ trợ sinh hoạt đến chăm sóc trí nhớ và điều dưỡng chuyên sâu với quy mô khoảng 240 phòng cùng dịch vụ chăm sóc 24/7.',
      'Sự kết hợp giữa nghỉ dưỡng 5 sao Vinpearl, y tế tiêu chuẩn quốc tế Vinmec và Học viện Minh Triết hứa hẹn mang đến trải nghiệm “Tuổi vàng rực rỡ” cùng những kỳ nghỉ khoáng nóng tái tạo năng lượng cho gia đình hội viên VinClub.',
    ],
  },
  {
    id: 'vinfast-jawa-pos-robotaxi',
    category: 'tech',
    categoryLabel: 'Công nghệ & Xe điện',
    badge: 'Quốc tế',
    title: 'VinFast thắng lớn tại Jawa Pos Awards 2026 & tiên phong Robotaxi AI cấp độ 4 cùng NVIDIA',
    source: 'vingroup.net',
    date: '21/12/2026',
    readTime: '3 phút đọc',
    image: '/assets/news/vinfast-robotaxi.webp',
    imageCaption: 'VinFast đẩy mạnh hệ sinh thái xe điện quốc tế và công nghệ lái tự động ứng dụng Agentic AI.',
    targetBrand: 'VinFast',
    summary:
      'VinFast được vinh danh tại Jawa Pos Awards 2026 nhờ đóng góp thúc đẩy hệ sinh thái xe điện Indonesia, đồng thời bắt tay Autobrains và NVIDIA phát triển Robotaxi cấp độ 4 đầu tiên tại Đông Nam Á.',
    highlights: [
      'Được vinh danh tại Jawa Pos Awards 2026 với hệ sinh thái xe điện toàn diện tại Indonesia.',
      'Triển khai chương trình Robotaxi cấp độ 4 ứng dụng Agentic AI cùng Autobrains và NVIDIA.',
      'Liên tiếp mở rộng dải sản phẩm xanh tại Philippines, Ấn Độ và các thị trường trọng điểm châu Á.',
    ],
    content: [
      'Ngày 21/12/2026, VinFast tiếp tục khẳng định dấu ấn mạnh mẽ trên bản đồ xe điện khu vực khi được vinh danh tại giải thưởng uy tín Jawa Pos Awards 2026 nhờ những nỗ lực xây dựng hệ sinh thái di chuyển thuần điện toàn diện tại Indonesia.',
      'Song song với tốc độ mở rộng thương mại tại Đông Nam Á và Nam Á — trong đó có việc ra mắt xe máy điện Kinet tại Philippines và vận hành tổ hợp lắp ráp tại Tamil Nadu (Ấn Độ) — VinFast còn bứt phá ở mảng công nghệ lái thông minh.',
      'Trước đó, VinFast cùng đối tác Autobrains và tập đoàn bán dẫn NVIDIA đã công bố triển khai chương trình Robotaxi cấp độ 4 ứng dụng Agentic AI đầu tiên tại Đông Nam Á, đưa công nghệ ô tô điện Việt Nam tiến sát chuẩn mực tự hành toàn cầu.',
    ],
  },
  {
    id: 'vingroup-top-350-the-gioi',
    category: 'group',
    categoryLabel: 'Tập đoàn',
    badge: 'Thành tựu',
    title: 'Vingroup tăng gần 500 bậc vào Top 350 Công ty tốt nhất thế giới, dẫn đầu nộp ngân sách Việt Nam',
    source: 'Báo Đầu Tư · VietNamNet',
    date: '10/09/2026',
    readTime: '3 phút đọc',
    image: '/assets/news/vingroup-skyline.webp',
    imageCaption: 'Vingroup khẳng định vị thế tập đoàn kinh tế tư nhân hàng đầu Việt Nam và vươn tầm khu vực.',
    targetBrand: 'Quỹ Vingroup',
    summary:
      'Vingroup ghi nhận bước nhảy vọt gần 500 bậc để góp mặt trong Top 350 Công ty tốt nhất thế giới, đồng thời vào Top 30 doanh nghiệp lớn nhất Đông Nam Á của Fortune và dẫn đầu bảng xếp hạng nộp ngân sách Việt Nam.',
    highlights: [
      'Tăng gần 500 bậc trong bảng xếp hạng toàn cầu, chính thức lọt Top 350 Công ty tốt nhất thế giới.',
      'Vào Top 30 doanh nghiệp lớn nhất Đông Nam Á theo xếp hạng của tạp chí Fortune.',
      'Đứng đầu danh sách 200 doanh nghiệp nộp ngân sách lớn nhất Việt Nam và Top 6 Nơi làm việc tốt nhất.',
    ],
    content: [
      'Trong năm 2026, Tập đoàn Vingroup liên tiếp lập nhiều cột mốc lịch sử trên các bảng xếp hạng uy tín trong nước và quốc tế. Nổi bật nhất là bước tiến tăng gần 500 bậc so với năm trước để góp mặt trong Top 350 Công ty tốt nhất thế giới.',
      'Ở quy mô khu vực, Vingroup tăng 11 bậc trong danh sách Fortune Southeast Asia 500 để lọt vào Top 30 doanh nghiệp lớn nhất Đông Nam Á, đồng thời dẫn đầu bảng xếp hạng 200 doanh nghiệp nộp ngân sách lớn nhất Việt Nam.',
      'Kết quả này phản ánh đà tăng trưởng đồng đều của các trụ cột chiến lược từ Công nghệ – Công nghiệp, Thương mại Dịch vụ đến Hạ tầng và Năng lượng xanh, củng cố niềm tin vững chắc cho đối tác, cổ đông và cộng đồng hội viên VinClub.',
    ],
  },
  {
    id: 'vindynamics-robot-vinspace',
    category: 'tech',
    categoryLabel: 'Công nghệ & Xe điện',
    badge: 'Đột phá',
    title: 'Hệ sinh thái công nghệ Vingroup bứt phá: Robot hình người Dyno & hợp đồng vệ tinh cùng SpaceX',
    source: 'vingroup.net · VietNamNet',
    date: '08/06/2026',
    readTime: '3 phút đọc',
    image: '/assets/news/vindynamics-robot.webp',
    imageCaption: 'VinDynamics phát triển robot hình người thế hệ mới kết hợp trí tuệ nhân tạo vật lý.',
    targetBrand: 'Quỹ Vingroup',
    summary:
      'VinDynamics hợp tác chiến lược cùng Skild AI phát triển robot hình người và trình diễn Dyno tại ICRA 2026 & Computex 2026, trong khi VinSpace ký hợp đồng phóng vệ tinh cùng SpaceX.',
    highlights: [
      'VinDynamics lần đầu giới thiệu người máy hình người Dyno tại hai sự kiện công nghệ toàn cầu ICRA & Computex 2026.',
      'Hợp tác chiến lược với Skild AI tăng tốc phát triển trí tuệ nhân tạo cho robot đa nhiệm.',
      'VinSpace công bố hợp đồng phóng vệ tinh với SpaceX, mở chương mới cho công nghiệp không gian Việt Nam.',
    ],
    content: [
      'Mảng Công nghệ – Công nghiệp của Tập đoàn Vingroup tiếp tục tạo tiếng vang lớn trên trường quốc tế khi VinDynamics chính thức ra mắt robot hình người Dyno tại hai diễn đàn công nghệ hàng đầu thế giới là ICRA 2026 và Computex 2026.',
      'Ngay sau màn trình diễn ứng dụng thực tế ấn tượng, VinDynamics công bố hợp tác chiến lược với Skild AI nhằm thúc đẩy năng lực nhận thức, thao tác khéo léo và ứng dụng robot hình người vào dịch vụ, sản xuất và đời sống.',
      'Song hành cùng đó, VinSpace đã ký kết hợp đồng phóng vệ tinh cùng SpaceX và Tập đoàn bắt tay Viện Hàn lâm Khoa học và Công nghệ Việt Nam nghiên cứu công nghệ mũi nhọn, hiện thực hóa tầm nhìn làm chủ khoa học – công nghệ lõi của người Việt.',
    ],
  },
  {
    id: 'vinmec-vamim-2026',
    category: 'community',
    categoryLabel: 'Y tế & Cộng đồng',
    badge: 'Y tế 5 sao',
    title: 'Vinmec khai trương Trung tâm Phẫu thuật Robot & tổ chức Hội nghị Y khoa Quốc tế VAMIM 2026',
    source: 'vingroup.net',
    date: '18/11/2026',
    readTime: '2 phút đọc',
    image: '/assets/news/vinmec-medical.webp',
    imageCaption: 'Hệ thống phẫu thuật robot công nghệ cao tại Hệ thống Y tế Hàn lâm Vinmec.',
    targetBrand: 'Quỹ Vingroup',
    summary:
      'Hệ thống Y tế Vinmec mở rộng Trung tâm Phẫu thuật Robot công nghệ cao, kết nối chuyên gia toàn cầu tại Hội nghị VAMIM 2026 và công bố Tuần lễ Y tế Toàn cầu Việt Nam 2027.',
    highlights: [
      'Ứng dụng hệ thống phẫu thuật robot thế hệ mới giúp tăng độ chính xác và rút ngắn thời gian hồi phục.',
      'Hội nghị Y khoa Quốc tế VAMIM 2026 quy tụ đông đảo chuyên gia đầu ngành trong và ngoài nước.',
      'Hội viên VinClub các hạng Gold, Platinum, Diamond được hưởng đặc quyền ưu tiên chăm sóc sức khỏe tại Vinmec.',
    ],
    content: [
      'Hệ thống Y tế Hàn lâm Vinmec tiếp tục khẳng định vị thế tiên phong trong đổi mới y khoa với việc mở rộng Trung tâm Phẫu thuật Robot công nghệ cao và tổ chức thành công Hội nghị Y khoa Quốc tế VAMIM 2026.',
      'Bên cạnh việc cập nhật các phác đồ điều trị chuẩn mực quốc tế, Vinmec cùng các đối tác đã công bố Tuần lễ Y tế Toàn cầu Việt Nam 2027 với sứ mệnh kết nối tri thức toàn cầu và nâng cao chất lượng chăm sóc sức khỏe cộng đồng.',
      'Trong hệ sinh thái VinClub, hội viên ở từng hạng thẻ đều nhận được các ưu đãi và đặc quyền ưu tiên thăm khám, tầm soát sức khỏe toàn diện tại hệ thống bệnh viện và phòng khám Vinmec trên toàn quốc.',
    ],
  },
  {
    id: 'tro-ly-cskh',
    category: 'community',
    categoryLabel: 'Y tế & Cộng đồng',
    badge: 'Hỗ trợ 24/7',
    title: 'Trợ lý CSKH VinClub trực tuyến 24/7 — Giải đáp mọi thắc mắc ngay trong ứng dụng',
    source: 'VinClub Care',
    date: 'Hôm nay',
    readTime: '1 phút đọc',
    image: null, // Không có ảnh thì hiện robot CSKH.
    opensChat: true,
    summary:
      'Đội ngũ CSKH VinClub trực tuyến 24/7 sẵn sàng hỗ trợ hội viên về nạp rút VNĐ, định danh CCCD, hợp đồng dự án và mọi quyền lợi hạng thẻ.',
  },
];

