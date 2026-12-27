import { and, asc, desc, eq, ilike, notInArray, or, sql } from 'drizzle-orm';
import {
  db,
  ensureRequiredSqlTables,
  isTransientSqlConnectionError,
  SqlDatabaseUnavailableError,
} from './index.ts';
import {
  investmentProjects,
  searchAnalyticsDaily,
  searchCatalogItems,
  searchHistory,
  users,
  type SearchCatalogItem,
  type SearchHistoryEntry,
  type SqlUser,
} from './schema.ts';

export type SearchCategory = 'feature' | 'project' | 'news' | 'utility';

export interface ProjectSyncInput {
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

export interface UnifiedSearchResult {
  items: SearchCatalogItem[];
  recentHistory: SearchHistoryEntry[];
  popularItems: SearchCatalogItem[];
}

export function normalizeVietnameseSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function getVietnamDateKey(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function isSecretPhrase(raw: string): boolean {
  const normalized = raw
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('vi-VN')
    .normalize('NFC');
  return normalized === 'tú yêu nhi';
}

interface CatalogSeedRow {
  itemKey: string;
  category: SearchCategory;
  label: string;
  subtitle: string;
  keywords: string;
  action: string;
  targetBrand?: string;
  badge?: string;
  sortOrder: number;
}

const DEFAULT_CATALOG_ITEMS: CatalogSeedRow[] = [
  // 8 chức năng ưa thích trên Trang chủ
  {
    itemKey: 'feature:uu-dai',
    category: 'feature',
    label: 'Ưu đãi đặc quyền',
    subtitle: 'Voucher & đặc quyền hội viên VinClub',
    keywords: 'uu dai dac quyen voucher qua tang khuyen mai chuc nang ua thich',
    action: 'Ưu đãi đặc quyền',
    badge: 'Đặc quyền',
    sortOrder: 10,
  },
  {
    itemKey: 'feature:vinhomes',
    category: 'feature',
    label: 'Vinhomes',
    subtitle: 'Dự án Đại đô thị & Bất động sản cao cấp',
    keywords: 'vinhomes bat dong san do thi ha long can gio global centre saigon park hai van bay',
    action: 'Vinhomes',
    targetBrand: 'Vinhomes',
    badge: 'Hệ sinh thái',
    sortOrder: 11,
  },
  {
    itemKey: 'feature:vinpearl',
    category: 'feature',
    label: 'Vinpearl',
    subtitle: 'Nghỉ dưỡng 5 sao Phú Quốc, Nha Trang & Mỹ Lâm',
    keywords: 'vinpearl nghi duong du lich phu quoc nha trang hon tre tuyen quang onsen',
    action: 'Vinpearl',
    targetBrand: 'Vinpearl',
    badge: 'Hệ sinh thái',
    sortOrder: 12,
  },
  {
    itemKey: 'feature:vinfast',
    category: 'feature',
    label: 'VinFast',
    subtitle: 'Hạ tầng Trạm sạc V-Green & Xe điện thông minh',
    keywords: 'vinfast xe dien tram sac vgreen hai phong pin robotaxi green sm',
    action: 'VinFast',
    targetBrand: 'VinFast',
    badge: 'Hệ sinh thái',
    sortOrder: 13,
  },
  {
    itemKey: 'feature:cam-nang',
    category: 'feature',
    label: 'Cẩm nang',
    subtitle: 'Đặc quyền hạng thẻ & hướng dẫn hội viên VinClub',
    keywords: 'cam nang dac quyen the hang the member gold platinum diamond huong dan',
    action: 'Cẩm nang',
    badge: 'Hội viên',
    sortOrder: 14,
  },
  {
    itemKey: 'feature:vong-quay',
    category: 'feature',
    label: 'Vòng quay may mắn',
    subtitle: 'Tham gia vòng quay nhận quà mỗi ngày',
    keywords: 'vong quay may man qua thuong diem danh nhan qua',
    action: 'Vòng quay may mắn',
    badge: 'Sự kiện',
    sortOrder: 15,
  },
  {
    itemKey: 'feature:quy-vingroup',
    category: 'feature',
    label: 'Quỹ Vingroup',
    subtitle: 'Quỹ Đầu tư Hệ sinh thái & Tăng trưởng bền vững',
    keywords: 'quy vingroup dau tu esg thanh khoan nav chung chi quy tich luy',
    action: 'Quỹ Vingroup',
    targetBrand: 'Quỹ Vingroup',
    badge: 'Đầu tư',
    sortOrder: 16,
  },
  {
    itemKey: 'feature:ve-chung-toi',
    category: 'feature',
    label: 'Về chúng tôi',
    subtitle: 'Giới thiệu hệ sinh thái VinClub & Tập đoàn Vingroup',
    keywords: 've chung toi gioi thieu vinclub vingroup tap doan lich su',
    action: 'Về chúng tôi',
    badge: 'Giới thiệu',
    sortOrder: 17,
  },

  // 5 tiện ích tài khoản nhanh
  {
    itemKey: 'utility:topup',
    category: 'utility',
    label: 'Nạp tiền',
    subtitle: 'Nạp VNĐ vào tài khoản hội viên nhanh chóng',
    keywords: 'nap tien chuyen khoan qr ngan hang so du vi',
    action: 'Nạp tiền',
    badge: 'Giao dịch',
    sortOrder: 20,
  },
  {
    itemKey: 'utility:withdraw',
    category: 'utility',
    label: 'Rút tiền',
    subtitle: 'Rút VNĐ về thẻ ngân hàng cá nhân liên kết',
    keywords: 'rut tien ngan hang the lien ket chuyen khoan ve vi',
    action: 'Rút tiền',
    badge: 'Giao dịch',
    sortOrder: 21,
  },
  {
    itemKey: 'utility:notifications',
    category: 'utility',
    label: 'Thông báo',
    subtitle: 'Biến động số dư & thông báo mở vốn dự án',
    keywords: 'thong bao bien dong so du du an chuong bao moi',
    action: 'Thông báo',
    badge: 'Cập nhật',
    sortOrder: 22,
  },
  {
    itemKey: 'utility:inbox',
    category: 'utility',
    label: 'Hộp thư',
    subtitle: 'Hợp đồng điện tử & tin nhắn từ hệ thống VinClub',
    keywords: 'hop thu hom thu hop dong ky dien tu tin nhan',
    action: 'Hộp thư',
    badge: 'Hội viên',
    sortOrder: 23,
  },
  {
    itemKey: 'utility:cskh',
    category: 'utility',
    label: 'Trợ lý CSKH 24/7',
    subtitle: 'Hỗ trợ nạp rút, CCCD, hợp đồng & quyền lợi hạng thẻ',
    keywords: 'cskh ho tro tro ly tu van chat 24/7 cham soc khach hang',
    action: 'CSKH',
    badge: 'Hỗ trợ 24/7',
    sortOrder: 24,
  },

  // Tin tức tiêu điểm trên Trang chủ
  {
    itemKey: 'news:vgreen-sieu-tram-sac-83',
    category: 'news',
    label: 'V-Green khai trương 10 siêu trạm sạc, hướng tới 83 trạm',
    subtitle: 'Công nghệ & Xe điện · Siêu trạm sạc xanh tích hợp lưu trữ BESS',
    keywords: 'vgreen sieu tram sac xe dien vinfast bess tet 83 tram',
    action: 'VinFast',
    targetBrand: 'VinFast',
    badge: 'Tin tức',
    sortOrder: 50,
  },
  {
    itemKey: 'news:vinhomes-sales-gallery-hcm',
    category: 'news',
    label: 'Khai trương Vinhomes Sales Gallery 21.000 m² tại TP.HCM',
    subtitle: 'BĐS & Nghỉ dưỡng · Green Paradise, Sài Gòn Park, Hải Vân Bay',
    keywords: 'vinhomes sales gallery tphcm green paradise sai gon park hai van bay',
    action: 'Vinhomes',
    targetBrand: 'Vinhomes',
    badge: 'Tin tức',
    sortOrder: 51,
  },
  {
    itemKey: 'news:green-sm-ha-noi-metro',
    category: 'news',
    label: 'Green SM hợp tác Hà Nội Metro kết nối di chuyển xanh',
    subtitle: 'Công nghệ & Xe điện · Đặt xe điện liền mạch trên ứng dụng đi tàu',
    keywords: 'green sm ha noi metro tau dien taxi dien gsm net zero',
    action: 'VinFast',
    targetBrand: 'VinFast',
    badge: 'Tin tức',
    sortOrder: 52,
  },
  {
    itemKey: 'news:vinpearl-tuyen-quang-jtown',
    category: 'news',
    label: 'Khai trương Vinpearl Tuyên Quang & khu phố J-Town',
    subtitle: 'BĐS & Nghỉ dưỡng · Khoáng nóng chuẩn Nhật & Vin New Horizon',
    keywords: 'vinpearl tuyen quang jtown khoang nong onsen my lam vin new horizon',
    action: 'Vinpearl',
    targetBrand: 'Vinpearl',
    badge: 'Tin tức',
    sortOrder: 53,
  },
  {
    itemKey: 'news:vinfast-jawa-pos-robotaxi',
    category: 'news',
    label: 'VinFast tiên phong Robotaxi AI cấp độ 4 cùng NVIDIA',
    subtitle: 'Công nghệ & Xe điện · Jawa Pos Awards 2026 & Autobrains',
    keywords: 'vinfast robotaxi ai nvidia jawa pos indonesia xe dien tu hanh',
    action: 'VinFast',
    targetBrand: 'VinFast',
    badge: 'Tin tức',
    sortOrder: 54,
  },
  {
    itemKey: 'news:vingroup-top-350-the-gioi',
    category: 'news',
    label: 'Vingroup vào Top 350 Công ty tốt nhất thế giới',
    subtitle: 'Tập đoàn · Top 30 Fortune Đông Nam Á & dẫn đầu nộp ngân sách',
    keywords: 'vingroup top 350 the gioi fortune dong nam a ngan sach',
    action: 'Quỹ Vingroup',
    targetBrand: 'Quỹ Vingroup',
    badge: 'Tin tức',
    sortOrder: 55,
  },
  {
    itemKey: 'news:vindynamics-robot-vinspace',
    category: 'news',
    label: 'VinDynamics ra mắt robot Dyno & VinSpace hợp tác SpaceX',
    subtitle: 'Công nghệ & Xe điện · Skild AI, ICRA & phóng vệ tinh',
    keywords: 'vindynamics robot dyno vinspace spacex ve tinh skild ai',
    action: 'Quỹ Vingroup',
    targetBrand: 'Quỹ Vingroup',
    badge: 'Tin tức',
    sortOrder: 56,
  },
  {
    itemKey: 'news:vinmec-vamim-2026',
    category: 'news',
    label: 'Vinmec mở rộng Trung tâm Phẫu thuật Robot & VAMIM 2026',
    subtitle: 'Y tế & Cộng đồng · Đặc quyền chăm sóc sức khỏe hội viên VinClub',
    keywords: 'vinmec phau thuat robot vamim y te benh vien suc khoe',
    action: 'Quỹ Vingroup',
    targetBrand: 'Quỹ Vingroup',
    badge: 'Tin tức',
    sortOrder: 57,
  },
];

const REQUIRED_SEARCH_SCHEMA = {
  users: ['id', 'uid', 'email', 'display_name', 'is_online', 'last_active_at', 'updated_at'],
  investment_projects: ['id', 'project_key', 'brand', 'name', 'is_open', 'sort_order'],
  search_catalog_items: [
    'id',
    'item_key',
    'category',
    'project_id',
    'label',
    'subtitle',
    'keywords',
    'search_normalized',
    'action',
    'hit_count',
    'sort_order',
  ],
  search_history: ['id', 'user_id', 'query', 'normalized_query', 'created_at'],
  search_analytics_daily: ['id', 'stat_date', 'normalized_query', 'search_count', 'click_count'],
} as const;

function rethrowSearchDbError(actionLabel: string, error: unknown): never {
  if (error instanceof SqlDatabaseUnavailableError) {
    throw error;
  }
  if (isTransientSqlConnectionError(error)) {
    throw new SqlDatabaseUnavailableError(
      'DB_UNAVAILABLE',
      `Cloud SQL tạm thời gián đoạn (${actionLabel}).`,
      { cause: error },
    );
  }
  console.error(`Failed during ${actionLabel}:`, error);
  throw new Error(`Database query failed while ${actionLabel}`, { cause: error });
}

let catalogSeedPromise: Promise<void> | null = null;

export async function ensureDefaultSearchCatalog(): Promise<void> {
  await ensureRequiredSqlTables(REQUIRED_SEARCH_SCHEMA);
  if (!catalogSeedPromise) {
    catalogSeedPromise = (async () => {
      try {
        const now = new Date();
        for (const item of DEFAULT_CATALOG_ITEMS) {
          const searchNormalized = normalizeVietnameseSearch(
            `${item.label} ${item.subtitle} ${item.keywords} ${item.targetBrand || ''} ${item.badge || ''}`,
          );
          await db
            .insert(searchCatalogItems)
            .values({
              itemKey: item.itemKey,
              category: item.category,
              label: item.label,
              subtitle: item.subtitle,
              keywords: item.keywords,
              searchNormalized,
              action: item.action,
              targetBrand: item.targetBrand || null,
              badge: item.badge || null,
              sortOrder: item.sortOrder,
              updatedAt: now,
            })
            .onConflictDoUpdate({
              target: searchCatalogItems.itemKey,
              set: {
                label: item.label,
                subtitle: item.subtitle,
                keywords: item.keywords,
                searchNormalized,
                action: item.action,
                targetBrand: item.targetBrand || null,
                badge: item.badge || null,
                sortOrder: item.sortOrder,
                updatedAt: now,
              },
            });
        }
      } catch (error) {
        catalogSeedPromise = null;
        rethrowSearchDbError('preparing search catalog', error);
      }
    })();
  }
  return catalogSeedPromise;
}

export async function getOrCreateSqlUser(
  uid: string,
  email: string,
  displayName?: string,
): Promise<SqlUser> {
  try {
    await ensureRequiredSqlTables({ users: REQUIRED_SEARCH_SCHEMA.users });
    const safeEmail = (email || `${uid}@member.vinclub.app`).trim().toLowerCase();
    const safeName = displayName?.trim() || null;
    const now = new Date();

    const [user] = await db
      .insert(users)
      .values({
        uid,
        email: safeEmail,
        displayName: safeName,
        isOnline: true,
        lastActiveAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: safeEmail,
          ...(safeName ? { displayName: safeName } : {}),
          isOnline: true,
          lastActiveAt: now,
          updatedAt: now,
        },
      })
      .returning();

    return user;
  } catch (error) {
    rethrowSearchDbError('resolving user profile', error);
  }
}

function resolveBrandAction(brandRaw: string | undefined): string {
  const brand = (brandRaw || '').trim().toLowerCase();
  if (brand.includes('vinhomes')) return 'Vinhomes';
  if (brand.includes('vinfast')) return 'VinFast';
  if (brand.includes('vinpearl')) return 'Vinpearl';
  if (brand.includes('quỹ') || brand.includes('quy') || brand.includes('vingroup')) {
    return 'Quỹ Vingroup';
  }
  return 'Vinhomes';
}

export async function syncProjectsToSearchCatalog(
  projects: ProjectSyncInput[],
): Promise<number> {
  if (!Array.isArray(projects) || projects.length === 0) return 0;

  try {
    await ensureDefaultSearchCatalog();
    const now = new Date();
    const cleanProjects = projects.slice(0, 60);
    let syncedCount = 0;

    for (let index = 0; index < cleanProjects.length; index++) {
      const p = cleanProjects[index];
      const id = String(p?.id || '').trim();
      const name = String(p?.name || '').trim();
      if (!id || !name) continue;

      const brand = String(p?.brand || '').trim() || 'Vinhomes';
      const action = resolveBrandAction(brand);
      const location = String(p?.location || '').trim();
      const rateLabel = String(p?.rateLabel || '').trim();
      const minAmountLabel = String(p?.minAmountLabel || '').trim();
      const subtitleParts = [
        p?.subtitle?.trim() || location || `Dự án ${brand}`,
        rateLabel ? `Lợi nhuận ${rateLabel}` : '',
        minAmountLabel ? `Từ ${minAmountLabel}` : '',
      ].filter(Boolean);
      const subtitle = subtitleParts.join(' · ').slice(0, 180);
      const keywords = normalizeVietnameseSearch(
        `du an dau tu ${brand} ${name} ${location} ${rateLabel} ${id}`,
      );
      const searchNormalized = normalizeVietnameseSearch(`${name} ${subtitle} ${keywords} ${brand}`);

      const scaleText = String(p?.scaleText || '').trim();
      const durationText = String(p?.durationText || '').trim();
      const durationMinutes =
        typeof p?.durationMinutes === 'number' && Number.isFinite(p.durationMinutes)
          ? Math.max(0, Math.round(p.durationMinutes))
          : null;
      const profitRateNum =
        typeof p?.profitRateNum === 'number' && Number.isFinite(p.profitRateNum)
          ? String(Math.round(p.profitRateNum * 100) / 100)
          : null;
      const minInvestment =
        typeof p?.minInvestmentRaw === 'number' && Number.isFinite(p.minInvestmentRaw)
          ? Math.max(0, Math.round(p.minInvestmentRaw))
          : 0;
      const maxInvestment =
        typeof p?.maxInvestmentRaw === 'number' && Number.isFinite(p.maxInvestmentRaw)
          ? Math.max(0, Math.round(p.maxInvestmentRaw))
          : 0;
      const progressPercent =
        typeof p?.progressPercent === 'number' && Number.isFinite(p.progressPercent)
          ? Math.min(100, Math.max(0, Math.round(p.progressPercent)))
          : 0;
      const isOpen = typeof p?.isOpen === 'boolean' ? p.isOpen : true;

      // Đồng bộ vào bảng quan hệ investment_projects trước để liên kết khóa ngoại
      const [projectRow] = await db
        .insert(investmentProjects)
        .values({
          projectKey: id,
          brand,
          name: name.slice(0, 160),
          location: location || null,
          scaleText: scaleText || null,
          subtitle: subtitle || null,
          profitRateLabel: rateLabel || null,
          profitRateNum,
          durationText: durationText || null,
          durationMinutes,
          minInvestment,
          maxInvestment,
          progressPercent,
          isOpen,
          sortOrder: 30 + index,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: investmentProjects.projectKey,
          set: {
            brand,
            name: name.slice(0, 160),
            location: location || null,
            scaleText: scaleText || null,
            subtitle: subtitle || null,
            profitRateLabel: rateLabel || null,
            profitRateNum,
            durationText: durationText || null,
            durationMinutes,
            minInvestment,
            maxInvestment,
            progressPercent,
            isOpen,
            sortOrder: 30 + index,
            updatedAt: now,
          },
        })
        .returning({ id: investmentProjects.id });

      await db
        .insert(searchCatalogItems)
        .values({
          itemKey: `project:${id}`,
          category: 'project',
          projectId: projectRow?.id ?? null,
          label: name.slice(0, 120),
          subtitle: subtitle || `Dự án ${brand}`,
          keywords,
          searchNormalized,
          action,
          targetBrand: brand,
          badge: 'Dự án',
          sortOrder: 30 + index,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: searchCatalogItems.itemKey,
          set: {
            projectId: projectRow?.id ?? null,
            label: name.slice(0, 120),
            subtitle: subtitle || `Dự án ${brand}`,
            keywords,
            searchNormalized,
            action,
            targetBrand: brand,
            badge: 'Dự án',
            sortOrder: 30 + index,
            updatedAt: now,
          },
        });
      syncedCount += 1;
    }

    return syncedCount;
  } catch (error) {
    rethrowSearchDbError('syncing search catalog', error);
  }
}

export async function queryUnifiedSearch(params: {
  uid: string;
  email: string;
  displayName?: string;
  rawQuery: string;
  category?: string;
  limit?: number;
}): Promise<UnifiedSearchResult> {
  const { uid, email, displayName, rawQuery, category } = params;
  const safeLimit = Math.min(Math.max(params.limit || 12, 1), 30);

  try {
    await ensureDefaultSearchCatalog();
    const sqlUser = await getOrCreateSqlUser(uid, email, displayName);

    const recentHistory = await db
      .select()
      .from(searchHistory)
      .where(eq(searchHistory.userId, sqlUser.id))
      .orderBy(desc(searchHistory.createdAt))
      .limit(8);

    const trimmed = rawQuery.trim();
    const allowedCategories: SearchCategory[] = ['feature', 'project', 'news', 'utility'];
    const categoryFilter =
      category && allowedCategories.includes(category as SearchCategory)
        ? eq(searchCatalogItems.category, category)
        : undefined;

    if (!trimmed || isSecretPhrase(trimmed)) {
      const popularItems = await db
        .select()
        .from(searchCatalogItems)
        .where(categoryFilter)
        .orderBy(desc(searchCatalogItems.hitCount), asc(searchCatalogItems.sortOrder))
        .limit(8);

      return {
        items: popularItems,
        recentHistory,
        popularItems,
      };
    }

    const normalized = normalizeVietnameseSearch(trimmed);
    const tokens = normalized.split(' ').filter((token) => token.length > 0).slice(0, 6);

    const tokenConditions = tokens.map((token) => {
      const pattern = `%${token}%`;
      return or(
        ilike(searchCatalogItems.searchNormalized, pattern),
        ilike(searchCatalogItems.label, pattern),
        ilike(searchCatalogItems.subtitle, pattern),
        ilike(searchCatalogItems.keywords, pattern),
      );
    });

    const whereClause = categoryFilter
      ? and(categoryFilter, ...tokenConditions)
      : and(...tokenConditions);

    const items = await db
      .select()
      .from(searchCatalogItems)
      .where(whereClause)
      .orderBy(desc(searchCatalogItems.hitCount), asc(searchCatalogItems.sortOrder))
      .limit(safeLimit);

    const popularItems =
      items.length === 0
        ? await db
            .select()
            .from(searchCatalogItems)
            .orderBy(desc(searchCatalogItems.hitCount), asc(searchCatalogItems.sortOrder))
            .limit(6)
        : [];

    return {
      items,
      recentHistory,
      popularItems,
    };
  } catch (error) {
    rethrowSearchDbError('searching catalog', error);
  }
}

export async function getUserSearchHistory(
  uid: string,
  email: string,
  displayName?: string,
): Promise<SearchHistoryEntry[]> {
  try {
    await ensureRequiredSqlTables({
      users: REQUIRED_SEARCH_SCHEMA.users,
      search_history: REQUIRED_SEARCH_SCHEMA.search_history,
    });
    const sqlUser = await getOrCreateSqlUser(uid, email, displayName);
    return await db
      .select()
      .from(searchHistory)
      .where(eq(searchHistory.userId, sqlUser.id))
      .orderBy(desc(searchHistory.createdAt))
      .limit(10);
  } catch (error) {
    rethrowSearchDbError('loading search history', error);
  }
}

export async function recordUserSearch(params: {
  uid: string;
  email: string;
  displayName?: string;
  query: string;
  selectedItemKey?: string;
  selectedLabel?: string;
  selectedAction?: string;
}): Promise<SearchHistoryEntry | null> {
  const cleanQuery = params.query.trim().slice(0, 120);
  if (!cleanQuery || isSecretPhrase(cleanQuery)) {
    return null;
  }

  try {
    await ensureRequiredSqlTables(REQUIRED_SEARCH_SCHEMA);
    const sqlUser = await getOrCreateSqlUser(params.uid, params.email, params.displayName);
    const normalizedQuery = normalizeVietnameseSearch(cleanQuery);
    const statDate = getVietnamDateKey();
    const now = new Date();

    // Xóa bản ghi trùng từ khóa trước đó của người dùng này để đưa lượt mới nhất lên đầu
    await db
      .delete(searchHistory)
      .where(
        and(
          eq(searchHistory.userId, sqlUser.id),
          eq(searchHistory.normalizedQuery, normalizedQuery),
        ),
      );

    const [inserted] = await db
      .insert(searchHistory)
      .values({
        userId: sqlUser.id,
        query: cleanQuery,
        normalizedQuery,
        selectedItemKey: params.selectedItemKey?.trim() || null,
        selectedLabel: params.selectedLabel?.trim() || null,
        selectedAction: params.selectedAction?.trim() || null,
      })
      .returning();

    // Ghi nhận thống kê từ khóa theo ngày
    const clicked = Boolean(params.selectedItemKey?.trim());
    await db
      .insert(searchAnalyticsDaily)
      .values({
        statDate,
        normalizedQuery,
        displayQuery: cleanQuery,
        searchCount: 1,
        clickCount: clicked ? 1 : 0,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [searchAnalyticsDaily.statDate, searchAnalyticsDaily.normalizedQuery],
        set: {
          displayQuery: cleanQuery,
          searchCount: sql`${searchAnalyticsDaily.searchCount} + 1`,
          clickCount: clicked
            ? sql`${searchAnalyticsDaily.clickCount} + 1`
            : searchAnalyticsDaily.clickCount,
          updatedAt: now,
        },
      });

    // Tăng lượt truy cập cho mục danh mục nếu người dùng chọn trực tiếp một kết quả
    if (params.selectedItemKey?.trim()) {
      await db
        .update(searchCatalogItems)
        .set({
          hitCount: sql`${searchCatalogItems.hitCount} + 1`,
          updatedAt: now,
        })
        .where(eq(searchCatalogItems.itemKey, params.selectedItemKey.trim()));
    }

    // Giới hạn tối đa 20 lịch sử tìm kiếm gần nhất mỗi người dùng
    const latestRows = await db
      .select({ id: searchHistory.id })
      .from(searchHistory)
      .where(eq(searchHistory.userId, sqlUser.id))
      .orderBy(desc(searchHistory.createdAt))
      .limit(20);

    if (latestRows.length === 20) {
      const keepIds = latestRows.map((row) => row.id);
      await db
        .delete(searchHistory)
        .where(
          and(
            eq(searchHistory.userId, sqlUser.id),
            notInArray(searchHistory.id, keepIds),
          ),
        );
    }

    return inserted;
  } catch (error) {
    rethrowSearchDbError('saving search history', error);
  }
}

export async function deleteUserSearchHistoryItem(
  uid: string,
  historyId: number,
): Promise<boolean> {
  if (!Number.isInteger(historyId) || historyId <= 0) return false;
  try {
    await ensureRequiredSqlTables({
      users: REQUIRED_SEARCH_SCHEMA.users,
      search_history: REQUIRED_SEARCH_SCHEMA.search_history,
    });
    const [sqlUser] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (!sqlUser) return false;

    const deleted = await db
      .delete(searchHistory)
      .where(
        and(
          eq(searchHistory.id, historyId),
          eq(searchHistory.userId, sqlUser.id),
        ),
      )
      .returning({ id: searchHistory.id });

    return deleted.length > 0;
  } catch (error) {
    rethrowSearchDbError('deleting search history item', error);
  }
}

export async function clearUserSearchHistory(uid: string): Promise<number> {
  try {
    await ensureRequiredSqlTables({
      users: REQUIRED_SEARCH_SCHEMA.users,
      search_history: REQUIRED_SEARCH_SCHEMA.search_history,
    });
    const [sqlUser] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (!sqlUser) return 0;

    const deleted = await db
      .delete(searchHistory)
      .where(eq(searchHistory.userId, sqlUser.id))
      .returning({ id: searchHistory.id });

    return deleted.length;
  } catch (error) {
    rethrowSearchDbError('clearing search history', error);
  }
}
