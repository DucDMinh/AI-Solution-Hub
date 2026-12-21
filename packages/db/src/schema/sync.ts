import { index, integer, pgTable, serial, text, timestamp, varchar } from 'drizzle-orm/pg-core';

export const syncLogs = pgTable(
  'sync_logs',
  {
    id: serial('id').primaryKey(),
    triggerType: varchar('trigger_type', { length: 16 }).notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    status: varchar('status', { length: 16 }).notNull(),
    totalRows: integer('total_rows').notNull().default(0),
    newAdded: integer('new_added').notNull().default(0),
    updatedRows: integer('updated_rows').notNull().default(0),
    restoredRows: integer('restored_rows').notNull().default(0),
    // CR-069: số cảnh báo tự lấy ảnh tổng hợp của đợt; KHÔNG nằm trong error_message/DTO sync.
    autoCoverWarnings: integer('auto_cover_warnings').notNull().default(0),
    errorMessage: text('error_message'),
  },
  (table) => ({
    startedAtIdx: index('sync_logs_started_at_idx').on(table.startedAt.desc()),
  }),
);
