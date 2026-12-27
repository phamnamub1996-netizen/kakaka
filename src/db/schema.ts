import {
  pgTable,
  serial,
  text,
  integer,
  bigint,
  boolean,
  numeric,
  timestamp,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

/**
 * 1. Hồ sơ hội viên VinClub đồng bộ theo Firebase Auth UID
 */
export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull(),
    displayName: text('display_name'),
    memberCode: text('member_code'),
    phone: text('phone'),
    tier: text('tier').default('member').notNull(), // 'member' | 'gold' | 'platinum' | 'diamond'
    availableBalance: bigint('available_balance', { mode: 'number' }).default(0).notNull(),
    lockedProjectBalance: bigint('locked_project_balance', { mode: 'number' }).default(0).notNull(),
    totalProfitAccumulated: bigint('total_profit_accumulated', { mode: 'number' })
      .default(0)
      .notNull(),
    kycStatus: text('kyc_status').default('unverified').notNull(), // 'unverified' | 'pending' | 'verified'
    isOnline: boolean('is_online').default(false).notNull(),
    lastActiveAt: timestamp('last_active_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_users_tier').on(table.tier),
    index('idx_users_member_code').on(table.memberCode),
  ],
);

/**
 * 2. Danh mục dự án đầu tư hệ sinh thái (Vinhomes, VinFast, Vinpearl, Quỹ VinGroup)
 */
export const investmentProjects = pgTable(
  'investment_projects',
  {
    id: serial('id').primaryKey(),
    projectKey: text('project_key').notNull().unique(),
    brand: text('brand').notNull(), // 'Vinhomes' | 'VinFast' | 'Vinpearl' | 'Quỹ VinGroup'
    name: text('name').notNull(),
    location: text('location'),
    scaleText: text('scale_text'),
    subtitle: text('subtitle'),
    profitRateLabel: text('profit_rate_label'),
    profitRateNum: numeric('profit_rate_num', { precision: 6, scale: 2 }),
    durationText: text('duration_text'),
    durationMinutes: integer('duration_minutes'),
    minInvestment: bigint('min_investment', { mode: 'number' }).default(0).notNull(),
    maxInvestment: bigint('max_investment', { mode: 'number' }).default(0).notNull(),
    progressPercent: integer('progress_percent').default(0).notNull(),
    isOpen: boolean('is_open').default(true).notNull(),
    sortOrder: integer('sort_order').default(100).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_investment_projects_brand').on(table.brand),
    index('idx_investment_projects_open_sort').on(table.isOpen, table.sortOrder),
  ],
);

/**
 * 3. Hợp đồng đầu tư điện tử của hội viên
 */
export const investmentContracts = pgTable(
  'investment_contracts',
  {
    id: serial('id').primaryKey(),
    contractKey: text('contract_key').notNull().unique(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    projectId: integer('project_id').references(() => investmentProjects.id, {
      onDelete: 'set null',
    }),
    contractCode: text('contract_code').notNull(),
    reconciliationCode: text('reconciliation_code'),
    brand: text('brand').notNull(),
    projectName: text('project_name').notNull(),
    principal: bigint('principal', { mode: 'number' }).notNull(),
    expectedProfit: bigint('expected_profit', { mode: 'number' }).default(0).notNull(),
    profitRateStr: text('profit_rate_str'),
    durationText: text('duration_text'),
    paymentMethod: text('payment_method').default('wallet').notNull(), // 'vpoint' | 'wallet' | 'bank'
    status: text('status').default('active').notNull(), // 'active' | 'completed'
    signedAt: timestamp('signed_at').defaultNow().notNull(),
    maturityAt: timestamp('maturity_at'),
    settledAt: timestamp('settled_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_investment_contracts_user_status').on(table.userId, table.status),
    index('idx_investment_contracts_project').on(table.projectId),
  ],
);

/**
 * 4. Sổ cái giao dịch nạp / rút / trả lãi / đầu tư
 */
export const transactions = pgTable(
  'transactions',
  {
    id: serial('id').primaryKey(),
    txKey: text('tx_key').notNull().unique(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    txCode: text('tx_code'),
    kind: text('kind').notNull(), // 'deposit' | 'withdraw' | 'interest' | 'investment' | 'other'
    status: text('status').default('completed').notNull(), // 'pending' | 'completed' | 'failed'
    title: text('title').notNull(),
    amountVnd: bigint('amount_vnd', { mode: 'number' }).notNull(),
    balanceAfter: bigint('balance_after', { mode: 'number' }),
    channel: text('channel'),
    note: text('note'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_transactions_user_created').on(table.userId, table.createdAt),
    index('idx_transactions_kind_status').on(table.kind, table.status),
  ],
);

/**
 * 5. Thông báo biến động số dư, mở vốn dự án & hệ thống
 */
export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    notifKey: text('notif_key').notNull().unique(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
    targetScope: text('target_scope').default('user').notNull(), // 'user' | 'all'
    type: text('type').notNull(), // 'in' | 'out' | 'project' | 'system'
    title: text('title').notNull(),
    content: text('content').notNull(),
    amountText: text('amount_text'),
    balanceText: text('balance_text'),
    accountMask: text('account_mask'),
    projectName: text('project_name'),
    badgeText: text('badge_text'),
    actionUrl: text('action_url'),
    isRead: boolean('is_read').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_notifications_user_read').on(table.userId, table.isRead),
    index('idx_notifications_scope_created').on(table.targetScope, table.createdAt),
  ],
);

/**
 * 6. Chỉ mục tìm kiếm hợp nhất trang chủ (tính năng, tiện ích, dự án, tin tức)
 */
export const searchCatalogItems = pgTable(
  'search_catalog_items',
  {
    id: serial('id').primaryKey(),
    itemKey: text('item_key').notNull().unique(),
    category: text('category').notNull(), // 'feature' | 'project' | 'news' | 'utility'
    projectId: integer('project_id').references(() => investmentProjects.id, {
      onDelete: 'set null',
    }),
    label: text('label').notNull(),
    subtitle: text('subtitle').notNull(),
    keywords: text('keywords').notNull(),
    searchNormalized: text('search_normalized').notNull(),
    action: text('action').notNull(),
    targetBrand: text('target_brand'),
    badge: text('badge'),
    hitCount: integer('hit_count').default(0).notNull(),
    sortOrder: integer('sort_order').default(100).notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_search_catalog_category').on(table.category),
    index('idx_search_catalog_sort').on(table.sortOrder),
    index('idx_search_catalog_project').on(table.projectId),
  ],
);

/**
 * 7. Lịch sử tìm kiếm cá nhân theo từng hội viên
 */
export const searchHistory = pgTable(
  'search_history',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    query: text('query').notNull(),
    normalizedQuery: text('normalized_query').notNull(),
    selectedItemKey: text('selected_item_key'),
    selectedLabel: text('selected_label'),
    selectedAction: text('selected_action'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_search_history_user_created').on(table.userId, table.createdAt),
  ],
);

/**
 * 8. Thống kê từ khóa tìm kiếm theo ngày (phục vụ gợi ý xu hướng)
 */
export const searchAnalyticsDaily = pgTable(
  'search_analytics_daily',
  {
    id: serial('id').primaryKey(),
    statDate: text('stat_date').notNull(), // 'YYYY-MM-DD'
    normalizedQuery: text('normalized_query').notNull(),
    displayQuery: text('display_query').notNull(),
    searchCount: integer('search_count').default(1).notNull(),
    clickCount: integer('click_count').default(0).notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_search_analytics_date_query').on(table.statDate, table.normalizedQuery),
    index('idx_search_analytics_count').on(table.searchCount),
  ],
);

/* ============================================================================
 * DRIZZLE RELATIONS
 * ============================================================================ */

export const usersRelations = relations(users, ({ many }) => ({
  investmentContracts: many(investmentContracts),
  transactions: many(transactions),
  notifications: many(notifications),
  searchHistory: many(searchHistory),
}));

export const investmentProjectsRelations = relations(investmentProjects, ({ many }) => ({
  contracts: many(investmentContracts),
  catalogItems: many(searchCatalogItems),
}));

export const investmentContractsRelations = relations(investmentContracts, ({ one }) => ({
  user: one(users, {
    fields: [investmentContracts.userId],
    references: [users.id],
  }),
  project: one(investmentProjects, {
    fields: [investmentContracts.projectId],
    references: [investmentProjects.id],
  }),
}));

export const transactionsRelations = relations(transactions, ({ one }) => ({
  user: one(users, {
    fields: [transactions.userId],
    references: [users.id],
  }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, {
    fields: [notifications.userId],
    references: [users.id],
  }),
}));

export const searchCatalogItemsRelations = relations(searchCatalogItems, ({ one }) => ({
  project: one(investmentProjects, {
    fields: [searchCatalogItems.projectId],
    references: [investmentProjects.id],
  }),
}));

export const searchHistoryRelations = relations(searchHistory, ({ one }) => ({
  user: one(users, {
    fields: [searchHistory.userId],
    references: [users.id],
  }),
}));

export type SqlUser = typeof users.$inferSelect;
export type SqlInvestmentProject = typeof investmentProjects.$inferSelect;
export type SqlInvestmentContract = typeof investmentContracts.$inferSelect;
export type SqlTransaction = typeof transactions.$inferSelect;
export type SqlNotification = typeof notifications.$inferSelect;
export type SearchCatalogItem = typeof searchCatalogItems.$inferSelect;
export type SearchHistoryEntry = typeof searchHistory.$inferSelect;
export type SearchAnalyticsDailyEntry = typeof searchAnalyticsDaily.$inferSelect;
