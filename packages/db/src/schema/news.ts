import {
  check,
  date,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  unique,
  varchar,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { syncLogs } from './sync';

// Bảng giá model AI lấy từ Google Sheet "Tin tức". Không có ID ổn định trên Sheet nên mỗi lần đồng bộ
// thay thế toàn bộ theo nhóm (DELETE group_key + INSERT) trong một transaction.
// `position` = số dòng thật trên Sheet; UNIQUE(group_key, position) chặn trùng dòng trong cùng nhóm.
export const newsPricingRows = pgTable(
  'news_pricing_rows',
  {
    id: serial('id').primaryKey(),
    groupKey: varchar('group_key', { length: 16 }).notNull(),
    position: integer('position').notNull(),
    updatedOn: date('updated_on', { mode: 'string' }).notNull(),
    provider: text('provider').notNull(),
    model: text('model').notNull(),
    kind: text('kind').notNull(),
    // Giá lưu text nguyên văn để giữ "N/A" và không sai số; UI mới định dạng.
    priceMain: text('price_main').notNull(),
    priceSecondary: text('price_secondary'),
    costEstimate: text('cost_estimate'),
    offer: text('offer').notNull().default(''),
    note: text('note').notNull().default(''),
    source: text('source').notNull().default(''),
    // Nullable: dòng cũ trước migration và ô nguồn không có link vẫn hợp lệ, chỉ bấm được khi có URL http(s).
    sourceUrl: text('source_url'),
    syncedAt: timestamp('synced_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    groupPositionUnique: unique('news_pricing_rows_group_position_unique').on(
      table.groupKey,
      table.position,
    ),
    groupKeyCheck: check('news_pricing_rows_group_key_check', sql`${table.groupKey} in ('image', 'chat')`),
  }),
);

// Kết quả đồng bộ Tin tức theo từng lượt sync_logs. Tách bảng riêng (không thêm cột vào sync_logs)
// để code chạy trước migration vẫn không làm hỏng phần Solutions.
export const newsSyncResults = pgTable('news_sync_results', {
  syncId: integer('sync_id')
    .primaryKey()
    .references(() => syncLogs.id, { onDelete: 'cascade' }),
  status: varchar('status', { length: 16 }).notNull(),
  totalRows: integer('total_rows').notNull().default(0),
  importedRows: integer('imported_rows').notNull().default(0),
  errorMessage: text('error_message'),
});

// Cụm tin từ tab "Cum Tin Tong Hop" trên Sheet. Đồng bộ thay thế toàn bộ (web phản ánh đúng Sheet, không giữ kho cũ),
// nên `position` (số dòng thật trên tab) UNIQUE để giữ thứ tự hiển thị.
export const newsClusters = pgTable(
  'news_clusters',
  {
    id: serial('id').primaryKey(),
    clusterKey: text('cluster_key').notNull(),
    code: text('code').notNull(),
    position: integer('position').notNull(),
    updatedOn: date('updated_on', { mode: 'string' }).notNull(),
    title: text('title').notNull(),
    imageSummary: text('image_summary').notNull().default(''),
    chatSummary: text('chat_summary').notNull().default(''),
    digest: text('digest').notNull().default(''),
    syncedAt: timestamp('synced_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    clusterKeyUnique: unique('news_clusters_cluster_key_unique').on(table.clusterKey),
    positionUnique: unique('news_clusters_position_unique').on(table.position),
  }),
);

// Deal chi tiết từ tab "Deal Giam Gia Chi Tiet" trên Sheet, mỗi deal thuộc một cụm. Xóa cụm thì xóa luôn deal (CASCADE).
// `position` là số dòng thật trên tab, UNIQUE toàn bảng vì mọi deal cùng nằm trong một tab.
export const newsDeals = pgTable(
  'news_deals',
  {
    id: serial('id').primaryKey(),
    clusterId: integer('cluster_id')
      .notNull()
      .references(() => newsClusters.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    updatedOn: date('updated_on', { mode: 'string' }).notNull(),
    groupKey: varchar('group_key', { length: 16 }).notNull(),
    provider: text('provider').notNull(),
    name: text('name').notNull(),
    // Giá và % lưu đúng chữ hiển thị trên Sheet (formattedValue), giống bảng giá model.
    originalPrice: text('original_price').notNull().default(''),
    dealPrice: text('deal_price').notNull().default(''),
    saving: text('saving').notNull().default(''),
    howTo: text('how_to').notNull().default(''),
    conditions: text('conditions').notNull().default(''),
    linkLabel: text('link_label').notNull().default(''),
    linkUrl: text('link_url'),
    syncedAt: timestamp('synced_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    clusterIdIdx: index('news_deals_cluster_id_idx').on(table.clusterId),
    positionUnique: unique('news_deals_position_unique').on(table.position),
    groupKeyCheck: check('news_deals_group_key_check', sql`${table.groupKey} in ('image', 'chat')`),
  }),
);
