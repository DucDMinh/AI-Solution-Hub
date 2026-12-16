import { describe, it, expect } from 'vitest';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { appUsers, authSessions } from '../schema/auth';
import { newsClusters, newsDeals, newsPricingRows, newsSyncResults } from '../schema/news';
import { syncLogs } from '../schema/sync';
import { aiSolutions } from '../schema/solutions';
import { notificationDeliveries } from '../schema/notifications';
import { tagDefinitions } from '../schema/tags';
import {
  telegramDeliveries,
  telegramSubscriberDomains,
  telegramSubscribers,
} from '../schema/telegram';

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

  it('ai_solutions đủ trường theo R-17/ERD, kể cả read_at (CR-061)', () => {
    const expected: Array<keyof typeof aiSolutions> = [
      'id', 'title', 'domain', 'techType', 'status',
      'statusUpdatedAt', 'statusUpdatedBy', 'statusVersion',
      'addedDate', 'deployYear', 'location', 'summary',
      'hardware', 'software', 'reason', 'impact',
      'metricsRaw', 'metricsJson', 'sourcesJson', 'operationDetails',
      'imagesJson', 'videosJson', 'tagsJson', 'scaleTier',
      'sheetUpdatedAt', 'feasibility', 'internalNote',
      'isShortlisted', 'isLiked', 'isRead', 'readAt', 'scrolledAt', 'customTags', 'evaluatedAt', 'syncedAt',
      'notifiedAt', 'isArchived',
    ];
    expect(expected.length).toBe(37);
    for (const col of expected) {
      expect(aiSolutions[col]).toBeDefined();
    }
  });

  it('read_at là timestamptz nullable, không default (bài đã đọc trước CR-061 giữ NULL)', () => {
    expect(aiSolutions.readAt.getSQLType()).toBe('timestamp with time zone');
    expect(aiSolutions.readAt.name).toBe('read_at');
    expect(aiSolutions.readAt.notNull).toBe(false);
    expect(aiSolutions.readAt.hasDefault).toBe(false);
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
      'price_main', 'price_secondary', 'cost_estimate', 'offer', 'note', 'source', 'source_url', 'synced_at',
    ]);
    expect(newsPricingRows.groupKey.getSQLType()).toBe('varchar(16)');
    expect(newsPricingRows.updatedOn.getSQLType()).toBe('date');
    expect(newsPricingRows.priceSecondary.notNull).toBe(false);
    expect(newsPricingRows.costEstimate.notNull).toBe(false);
    expect(newsPricingRows.sourceUrl.getSQLType()).toBe('text');
    expect(newsPricingRows.sourceUrl.notNull).toBe(false);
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

  it('news_clusters có đủ cột, UNIQUE cluster_key và position, text mô tả mặc định rỗng', () => {
    const config = getTableConfig(newsClusters);
    expect(config.name).toBe('news_clusters');
    expect(config.columns.map((column) => column.name)).toEqual([
      'id', 'cluster_key', 'code', 'position', 'updated_on', 'title',
      'image_summary', 'chat_summary', 'digest', 'synced_at',
    ]);
    expect(newsClusters.id.primary).toBe(true);
    expect(newsClusters.updatedOn.getSQLType()).toBe('date');
    expect(newsClusters.syncedAt.getSQLType()).toBe('timestamp with time zone');
    for (const column of [newsClusters.clusterKey, newsClusters.code, newsClusters.position, newsClusters.updatedOn, newsClusters.title]) {
      expect(column.notNull).toBe(true);
    }
    for (const column of [newsClusters.imageSummary, newsClusters.chatSummary, newsClusters.digest]) {
      expect(column.notNull).toBe(true);
      expect(column.default).toBe('');
    }
    const uniqueColumns = config.uniqueConstraints.map((unique) => unique.columns.map((column) => column.name));
    expect(uniqueColumns).toEqual(expect.arrayContaining([['cluster_key'], ['position']]));
    expect(uniqueColumns).toHaveLength(2);
  });

  it('news_deals có đủ cột, FK cluster_id cascade, index cluster_id, UNIQUE position và CHECK nhóm', () => {
    const config = getTableConfig(newsDeals);
    expect(config.name).toBe('news_deals');
    expect(config.columns.map((column) => column.name)).toEqual([
      'id', 'cluster_id', 'position', 'updated_on', 'group_key', 'provider', 'name',
      'original_price', 'deal_price', 'saving', 'how_to', 'conditions', 'link_label', 'link_url', 'synced_at',
    ]);
    for (const column of [newsDeals.clusterId, newsDeals.position, newsDeals.updatedOn, newsDeals.groupKey]) {
      expect(column.notNull).toBe(true);
    }
    expect(config.foreignKeys).toHaveLength(1);
    expect(config.foreignKeys[0]?.reference().foreignTable).toBe(newsClusters);
    expect(config.foreignKeys[0]?.onDelete).toBe('cascade');
    expect(config.indexes.map((item) => item.config.name)).toContain('news_deals_cluster_id_idx');
    expect(config.uniqueConstraints.map((unique) => unique.columns.map((column) => column.name))).toEqual([['position']]);
    expect(newsDeals.groupKey.getSQLType()).toBe('varchar(16)');
    expect(config.checks.map((check) => check.name)).toEqual(['news_deals_group_key_check']);
    for (const column of [newsDeals.provider, newsDeals.name]) {
      expect(column.notNull).toBe(true);
    }
    for (const column of [
      newsDeals.originalPrice, newsDeals.dealPrice, newsDeals.saving,
      newsDeals.howTo, newsDeals.conditions, newsDeals.linkLabel,
    ]) {
      expect(column.notNull).toBe(true);
      expect(column.default).toBe('');
    }
    expect(newsDeals.linkUrl.notNull).toBe(false);
  });

  it('notification_deliveries có đủ cột, FK solution_id cascade, UNIQUE(solution_id, channel) và index (channel, state)', () => {
    const config = getTableConfig(notificationDeliveries);
    expect(config.name).toBe('notification_deliveries');
    expect(config.columns.map((column) => column.name)).toEqual([
      'id', 'solution_id', 'channel', 'state', 'retry_count', 'last_error',
      'sync_log_id', 'claimed_at', 'sent_at', 'created_at', 'updated_at',
    ]);
    expect(notificationDeliveries.id.primary).toBe(true);
    expect(notificationDeliveries.solutionId.getSQLType()).toBe('varchar(120)');
    expect(notificationDeliveries.solutionId.notNull).toBe(true);
    expect(notificationDeliveries.channel.getSQLType()).toBe('varchar(16)');
    expect(notificationDeliveries.channel.notNull).toBe(true);
    expect(notificationDeliveries.state.getSQLType()).toBe('varchar(16)');
    expect(notificationDeliveries.state.notNull).toBe(true);
    expect(notificationDeliveries.state.default).toBe('pending');
    expect(notificationDeliveries.retryCount.notNull).toBe(true);
    expect(notificationDeliveries.retryCount.default).toBe(0);
    expect(notificationDeliveries.lastError.getSQLType()).toBe('text');
    expect(notificationDeliveries.lastError.notNull).toBe(false);
    expect(notificationDeliveries.syncLogId.notNull).toBe(false);
    expect(notificationDeliveries.claimedAt.notNull).toBe(false);
    expect(notificationDeliveries.sentAt.notNull).toBe(false);
    expect(notificationDeliveries.createdAt.notNull).toBe(true);
    expect(notificationDeliveries.updatedAt.notNull).toBe(true);

    expect(config.foreignKeys).toHaveLength(1);
    expect(config.foreignKeys[0]?.reference().foreignTable).toBe(aiSolutions);
    expect(config.foreignKeys[0]?.onDelete).toBe('cascade');

    const uniqueColumns = config.uniqueConstraints.map((unique) => unique.columns.map((column) => column.name));
    expect(uniqueColumns).toEqual([['solution_id', 'channel']]);
    expect(config.indexes.map((item) => item.config.name)).toContain('notification_deliveries_channel_state_idx');
  });

  it('telegram_subscribers có chat_id bigint PK, all_domains mặc định true và không có cột dữ liệu Telegram khác', () => {
    const config = getTableConfig(telegramSubscribers);
    expect(config.name).toBe('telegram_subscribers');
    expect(config.columns.map((column) => column.name)).toEqual([
      'chat_id', 'all_domains', 'created_at', 'updated_at',
    ]);
    expect(telegramSubscribers.chatId.primary).toBe(true);
    expect(telegramSubscribers.chatId.getSQLType()).toBe('bigint');
    expect(telegramSubscribers.allDomains.notNull).toBe(true);
    expect(telegramSubscribers.allDomains.default).toBe(true);
    expect(telegramSubscribers.createdAt.notNull).toBe(true);
    expect(telegramSubscribers.updatedAt.notNull).toBe(true);
    expect(config.foreignKeys).toHaveLength(0);
  });

  it('telegram_subscriber_domains có PK (chat_id, domain_slug) và FK chat_id cascade', () => {
    const config = getTableConfig(telegramSubscriberDomains);
    expect(config.name).toBe('telegram_subscriber_domains');
    expect(config.columns.map((column) => column.name)).toEqual(['chat_id', 'domain_slug']);
    expect(telegramSubscriberDomains.domainSlug.getSQLType()).toBe('varchar(120)');
    expect(telegramSubscriberDomains.domainSlug.notNull).toBe(true);
    expect(config.primaryKeys).toHaveLength(1);
    expect(config.primaryKeys[0]?.columns.map((column) => column.name)).toEqual(['chat_id', 'domain_slug']);
    expect(config.foreignKeys).toHaveLength(1);
    expect(config.foreignKeys[0]?.reference().foreignTable).toBe(telegramSubscribers);
    expect(config.foreignKeys[0]?.onDelete).toBe('cascade');
  });

  it('telegram_deliveries có đủ cột, FK cascade tới subscriber và solution, UNIQUE(chat_id, solution_id), index (state, chat_id) và (solution_id)', () => {
    const config = getTableConfig(telegramDeliveries);
    expect(config.name).toBe('telegram_deliveries');
    expect(config.columns.map((column) => column.name)).toEqual([
      'id', 'chat_id', 'solution_id', 'state', 'retry_count', 'last_error',
      'sync_log_id', 'claimed_at', 'sent_at', 'created_at', 'updated_at',
    ]);
    expect(telegramDeliveries.id.primary).toBe(true);
    expect(telegramDeliveries.chatId.getSQLType()).toBe('bigint');
    expect(telegramDeliveries.chatId.notNull).toBe(true);
    expect(telegramDeliveries.solutionId.getSQLType()).toBe('varchar(120)');
    expect(telegramDeliveries.solutionId.notNull).toBe(true);
    expect(telegramDeliveries.state.getSQLType()).toBe('varchar(16)');
    expect(telegramDeliveries.state.notNull).toBe(true);
    expect(telegramDeliveries.state.default).toBe('pending');
    expect(telegramDeliveries.retryCount.notNull).toBe(true);
    expect(telegramDeliveries.retryCount.default).toBe(0);
    expect(telegramDeliveries.lastError.getSQLType()).toBe('text');
    expect(telegramDeliveries.lastError.notNull).toBe(false);
    expect(telegramDeliveries.syncLogId.notNull).toBe(false);
    expect(telegramDeliveries.claimedAt.notNull).toBe(false);
    expect(telegramDeliveries.sentAt.notNull).toBe(false);

    const foreignTables = config.foreignKeys.map((foreignKey) => foreignKey.reference().foreignTable);
    expect(foreignTables).toEqual([telegramSubscribers, aiSolutions]);
    for (const foreignKey of config.foreignKeys) {
      expect(foreignKey.onDelete).toBe('cascade');
    }

    const uniqueColumns = config.uniqueConstraints.map((unique) => unique.columns.map((column) => column.name));
    expect(uniqueColumns).toEqual([['chat_id', 'solution_id']]);
    const indexColumns = config.indexes.map((item) => item.config.columns.map((column) => (column as { name: string }).name));
    expect(indexColumns).toEqual(expect.arrayContaining([['state', 'chat_id'], ['solution_id']]));
    expect(indexColumns).toHaveLength(2);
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
