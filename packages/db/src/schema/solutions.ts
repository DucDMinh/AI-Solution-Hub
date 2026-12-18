import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  timestamp,
  varchar,
  text,
} from 'drizzle-orm/pg-core';

export const aiSolutions = pgTable(
  'ai_solutions',
  {
    // --- Khóa và trường nguồn Sheet (R-09 / R-17) ---
    id: varchar('id', { length: 120 }).primaryKey(),
    title: text('title').notNull(),
    domain: varchar('domain', { length: 64 }).notNull(),
    techType: varchar('tech_type', { length: 32 }).notNull(),
    status: varchar('status', { length: 16 }).notNull(),
    statusUpdatedAt: timestamp('status_updated_at', { withTimezone: true }),
    statusUpdatedBy: varchar('status_updated_by', { length: 16 }),
    statusVersion: integer('status_version').notNull().default(1),
    addedDate: date('added_date').notNull(),
    deployYear: text('deploy_year'),
    location: text('location').notNull(),
    summary: text('summary').notNull(),
    hardware: text('hardware'),
    software: text('software').notNull(),
    reason: text('reason').notNull(),
    impact: text('impact').notNull(),
    metricsRaw: text('metrics_raw'),
    metricsJson: jsonb('metrics_json').notNull().default([]),
    sourcesJson: jsonb('sources_json').notNull().default([]),
    operationDetails: text('operation_details').notNull(),
    imagesJson: jsonb('images_json').notNull().default([]),
    videosJson: jsonb('videos_json').notNull().default([]),
    tagsJson: jsonb('tags_json').notNull().default([]),
    scaleTier: varchar('scale_tier', { length: 16 }),
    sheetUpdatedAt: timestamp('sheet_updated_at', { withTimezone: true }),

    // --- Dữ liệu nội bộ (R-12: sync không ghi đè) ---
    feasibility: varchar('feasibility', { length: 20 }),
    internalNote: text('internal_note'),
    isShortlisted: boolean('is_shortlisted').notNull().default(false),
    isLiked: boolean('is_liked').notNull().default(false),
    isRead: boolean('is_read').notNull().default(false),
    // CR-061: thời điểm đánh dấu đọc, NULL = chưa đọc hoặc đọc trước migration 0010 (không backfill).
    readAt: timestamp('read_at', { withTimezone: true }),
    scrolledAt: timestamp('scrolled_at', { withTimezone: true }),
    customTags: jsonb('custom_tags').notNull().default([]),
    evaluatedAt: timestamp('evaluated_at', { withTimezone: true }),
    // CR-069: ảnh tự lấy từ trang nguồn. Sync KHÔNG ghi các cột này (chỉ app tự lấy ảnh ghi),
    // `imageUrl` vẫn là ảnh Sheet và `images_json` không đổi.
    autoCoverUrl: text('auto_cover_url'),
    // Mốc lượt thử gần nhất: vừa là khoảng nghỉ 24h, vừa là thứ tự claim (ưu tiên lượt cũ nhất).
    autoCoverAttemptedAt: timestamp('auto_cover_attempted_at', { withTimezone: true }),
    // Vị trí duyệt sources_json để lượt sau tiếp tục phần chưa thử; fingerprint reset khi nguồn đổi.
    autoCoverCursor: integer('auto_cover_cursor'),
    autoCoverSourcesKey: text('auto_cover_sources_key'),
    syncedAt: timestamp('synced_at', { withTimezone: true }).notNull().defaultNow(),
    notifiedAt: timestamp('notified_at', { withTimezone: true }),
    isArchived: boolean('is_archived').notNull().default(false),
  },
  (table) => ({
    // Index filter theo R-17 / ERD §4: status, is_archived, domain, tech_type, feasibility.
    archivedStatusIdx: index('ai_solutions_is_archived_status_idx').on(
      table.isArchived,
      table.status,
    ),
    feasibilityIdx: index('ai_solutions_feasibility_idx').on(table.feasibility),
    domainIdx: index('ai_solutions_domain_idx').on(table.domain),
    techTypeIdx: index('ai_solutions_tech_type_idx').on(table.techType),
    scaleTierIdx: index('ai_solutions_scale_tier_idx').on(table.scaleTier),
    isShortlistedIdx: index('ai_solutions_is_shortlisted_idx').on(
      table.isShortlisted,
    ),
    archivedFeasibilityIdx: index('ai_solutions_is_archived_feasibility_idx').on(
      table.isArchived,
      table.feasibility,
    ),
    sheetUpdatedAtIdx: index('ai_solutions_sheet_updated_at_idx').on(
      table.sheetUpdatedAt,
    ),
    addedDateIdx: index('ai_solutions_added_date_idx').on(table.addedDate),
    notifiedAtArchivedIdx: index('ai_solutions_notified_at_archived_idx').on(
      table.notifiedAt,
      table.isArchived,
    ),
  }),
);
