import { describe, it, expect } from 'vitest';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { appUsers, authSessions } from '../schema/auth';
import { newsPricingRows, newsSyncResults } from '../schema/news';
import { syncLogs } from '../schema/sync';
import { aiSolutions } from '../schema/solutions';
import { tagDefinitions } from '../schema/tags';

describe('@aih/db schema', () => {
  it('auth tables có cột mong đợi', () => {
    expect(appUsers.id).toBeDefined();
    expect(appUsers.username).toBeDefined();
    expect(appUsers.passwordHash).toBeDefined();
    expect(appUsers.passwordUpdatedAt).toBeDefined();
    expect(appUsers.createdAt).toBeDefined();

    expect(authSessions.id).toBeDefined();
    expect(authSessions.userId).toBeDefined();
    expect(authSessions.tokenHash).toBeDefined();
    expect(authSessions.createdAt).toBeDefined();
    expect(authSessions.expiresAt).toBeDefined();
    expect(authSessions.lastSeenAt).toBeDefined();
    expect(authSessions.revokedAt).toBeDefined();
  });

  it('ai_solutions đủ 33 trường theo R-17/ERD', () => {
    const expected: Array<keyof typeof aiSolutions> = [
      'id', 'title', 'domain', 'techType', 'status',
      'statusUpdatedAt', 'statusUpdatedBy', 'statusVersion',
      'addedDate', 'deployYear', 'location', 'summary',
      'hardware', 'software', 'reason', 'impact',
      'metricsRaw', 'metricsJson', 'sourcesJson', 'operationDetails',
      'imagesJson', 'videosJson', 'tagsJson', 'scaleTier',
      'sheetUpdatedAt', 'feasibility', 'internalNote',
      'isShortlisted', 'customTags', 'evaluatedAt', 'syncedAt',
      'notifiedAt', 'isArchived',
    ];
    expect(expected.length).toBe(33);
    for (const col of expected) {
      expect(aiSolutions[col]).toBeDefined();
    }
  });

  it('các cột chữ mô tả đã nới dùng text và metrics_raw cho phép bản ghi cũ', () => {
    for (const column of [aiSolutions.title, aiSolutions.location, aiSolutions.deployYear, aiSolutions.metricsRaw]) {
      expect(column.getSQLType()).toBe('text');
    }
    expect(aiSolutions.metricsRaw.notNull).toBe(false);
    expect(aiSolutions.deployYear.notNull).toBe(false);
  });

  it('news_pricing_rows có đủ cột, UNIQUE(group_key, position) và CHECK nhóm', () => {
    const config = getTableConfig(newsPricingRows);
    expect(config.name).toBe('news_pricing_rows');
    expect(config.columns.map((column) => column.name)).toEqual([
      'id', 'group_key', 'position', 'updated_on', 'provider', 'model', 'kind',
      'price_main', 'price_secondary', 'cost_estimate', 'offer', 'note', 'source', 'synced_at',
    ]);
    expect(newsPricingRows.groupKey.getSQLType()).toBe('varchar(16)');
    expect(newsPricingRows.updatedOn.getSQLType()).toBe('date');
    expect(newsPricingRows.priceSecondary.notNull).toBe(false);
    expect(newsPricingRows.costEstimate.notNull).toBe(false);
    for (const column of [newsPricingRows.offer, newsPricingRows.note, newsPricingRows.source]) {
      expect(column.notNull).toBe(true);
      expect(column.default).toBe('');
    }
    expect(config.uniqueConstraints).toHaveLength(1);
    expect(config.uniqueConstraints[0]?.columns.map((column) => column.name)).toEqual(['group_key', 'position']);
    expect(config.checks.map((check) => check.name)).toEqual(['news_pricing_rows_group_key_check']);
  });

  it('news_sync_results khóa chính là sync_id, xóa theo sync_logs', () => {
    const config = getTableConfig(newsSyncResults);
    expect(config.name).toBe('news_sync_results');
    expect(newsSyncResults.syncId.primary).toBe(true);
    expect(config.foreignKeys).toHaveLength(1);
    const reference = config.foreignKeys[0]?.reference();
    expect(reference?.foreignTable).toBe(syncLogs);
    expect(config.foreignKeys[0]?.onDelete).toBe('cascade');
    expect(newsSyncResults.errorMessage.notNull).toBe(false);
    expect(newsSyncResults.totalRows.default).toBe(0);
    expect(newsSyncResults.importedRows.default).toBe(0);
  });

  it('tag_definitions có cột R-18', () => {
    const expected: Array<keyof typeof tagDefinitions> = [
      'id', 'groupKey', 'slug', 'displayLabel', 'colorHex',
      'sortOrder', 'isActive', 'aliases',
    ];
    for (const col of expected) {
      expect(tagDefinitions[col]).toBeDefined();
    }
  });
});
