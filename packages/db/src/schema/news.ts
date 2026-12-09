import {
  check,
  date,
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
