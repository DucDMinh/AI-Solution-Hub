import { index, integer, pgTable, serial, text, timestamp, unique, varchar } from 'drizzle-orm/pg-core';
import { aiSolutions } from './solutions';

// Trạng thái gửi thông báo theo từng giải pháp và từng kênh (R-36). Mỗi (solution_id, channel) có đúng
// một dòng: phần đã gửi không gửi lại, phần chưa gửi được thử lại ở đợt đồng bộ sau.
// Không có cột digest_date: không còn khái niệm digest theo ngày; `notified_at` cũ không dùng để chọn bài.
export const notificationDeliveries = pgTable(
  'notification_deliveries',
  {
    id: serial('id').primaryKey(),
    solutionId: varchar('solution_id', { length: 120 })
      .notNull()
      .references(() => aiSolutions.id, { onDelete: 'cascade' }),
    channel: varchar('channel', { length: 16 }).notNull(),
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
    solutionChannelUnique: unique('notification_deliveries_solution_channel_unique').on(
      table.solutionId,
      table.channel,
    ),
    channelStateIdx: index('notification_deliveries_channel_state_idx').on(table.channel, table.state),
  }),
);
