import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';

export const tagDefinitions = pgTable(
  'tag_definitions',
  {
    id: serial('id').primaryKey(),
    groupKey: varchar('group_key', { length: 64 }).notNull(),
    slug: varchar('slug', { length: 120 }).notNull(),
    displayLabel: varchar('display_label', { length: 255 }).notNull(),
    colorHex: varchar('color_hex', { length: 7 }),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    aliases: jsonb('aliases').notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    groupKeySlugUnique: uniqueIndex(
      'tag_definitions_group_key_slug_unique',
    ).on(table.groupKey, table.slug),
    groupKeySortOrderIdx: index('tag_definitions_group_key_sort_order_idx').on(
      table.groupKey,
      table.sortOrder,
      table.isActive,
    ),
  }),
);
