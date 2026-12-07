import { describe, it, expect } from 'vitest';
import { appUsers, authSessions } from '../schema/auth';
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

  it('ai_solutions đủ 32 trường theo R-17/ERD', () => {
    const expected: Array<keyof typeof aiSolutions> = [
      'id', 'title', 'domain', 'techType', 'status',
      'statusUpdatedAt', 'statusUpdatedBy', 'statusVersion',
      'addedDate', 'deployYear', 'location', 'summary',
      'hardware', 'software', 'reason', 'impact',
      'metricsJson', 'sourcesJson', 'operationDetails',
      'imagesJson', 'videosJson', 'tagsJson', 'scaleTier',
      'sheetUpdatedAt', 'feasibility', 'internalNote',
      'isShortlisted', 'customTags', 'evaluatedAt', 'syncedAt',
      'notifiedAt', 'isArchived',
    ];
    expect(expected.length).toBe(32);
    for (const col of expected) {
      expect(aiSolutions[col]).toBeDefined();
    }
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
