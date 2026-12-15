import {
  bigint,
  boolean,
  index,
  integer,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  unique,
  varchar,
} from 'drizzle-orm/pg-core';
import { aiSolutions } from './solutions';

// Người đăng ký Telegram tự đăng ký (R-36). Chỉ lưu chat_id; không lưu tên, username hay ngôn ngữ.
// all_domains = true nghĩa là nhận mọi lĩnh vực; false thì chỉ nhận các domain trong telegram_subscriber_domains.
export const telegramSubscribers = pgTable('telegram_subscribers', {
  chatId: bigint('chat_id', { mode: 'number' }).primaryKey(),
  allDomains: boolean('all_domains').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// Các domain mà một người đăng ký chọn khi all_domains = false. Xoá người đăng ký thì xoá luôn các dòng này.
export const telegramSubscriberDomains = pgTable(
  'telegram_subscriber_domains',
  {
    chatId: bigint('chat_id', { mode: 'number' })
      .notNull()
      .references(() => telegramSubscribers.chatId, { onDelete: 'cascade' }),
    domainSlug: varchar('domain_slug', { length: 120 }).notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.chatId, table.domainSlug] }),
  }),
);

// Trạng thái gửi thông báo giải pháp mới tới từng người đăng ký. Mỗi (chat_id, solution_id) có đúng một dòng
// để không gửi trùng. state: pending | sending | sent | failed | cancelled.
export const telegramDeliveries = pgTable(
  'telegram_deliveries',
  {
    id: serial('id').primaryKey(),
    chatId: bigint('chat_id', { mode: 'number' })
      .notNull()
      .references(() => telegramSubscribers.chatId, { onDelete: 'cascade' }),
    solutionId: varchar('solution_id', { length: 120 })
      .notNull()
      .references(() => aiSolutions.id, { onDelete: 'cascade' }),
    state: varchar('state', { length: 16 }).notNull().default('pending'),
    retryCount: integer('retry_count').notNull().default(0),
    // Đã lọc secret (token bot) trước khi ghi; không bao giờ chứa token.
    lastError: text('last_error'),
    // Đợt đồng bộ đã tạo dòng này. Không FK: giữ nguyên lịch sử khi sync_logs bị dọn.
    syncLogId: integer('sync_log_id'),
    // Lease khi state = 'sending'.
    claimedAt: timestamp('claimed_at', { withTimezone: true }),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    chatSolutionUnique: unique('telegram_deliveries_chat_solution_unique').on(table.chatId, table.solutionId),
    stateChatIdx: index('telegram_deliveries_state_chat_idx').on(table.state, table.chatId),
    solutionIdx: index('telegram_deliveries_solution_id_idx').on(table.solutionId),
  }),
);
