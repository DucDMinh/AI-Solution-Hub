import { describe, it, expect } from 'vitest';
import { parseVietnamTimestamp, VIETNAM_TIMEZONE } from '../time/tz';
import { makeSolutionComparator, sortSolutions } from '../sort/comparator';
import { normalizeSlug, isValidSlug } from '../slug';
import { canTransition, transitionStatus } from '../status/transition';

// Smoke test cho toolchain vitest của workspace (giữ nguyên từ task 0.01).
describe('@aih/core placeholder', () => {
  it('placeholder smoke test passes', () => {
    expect(true).toBe(true);
  });
});

describe('timezone (Asia/Ho_Chi_Minh)', () => {
  it('VIETNAM_TIMEZONE là Asia/Ho_Chi_Minh', () => {
    expect(VIETNAM_TIMEZONE).toBe('Asia/Ho_Chi_Minh');
  });

  it('timestamp không offset được hiểu theo giờ Việt Nam (UTC+7)', () => {
    // 14:30 Việt Nam = 07:30 UTC
    const vietnamLocal = parseVietnamTimestamp('2026-12-07 14:30:00');
    const withOffset = parseVietnamTimestamp('2026-12-07T14:30:00+07:00');
    expect(vietnamLocal.getTime()).toBe(withOffset.getTime());
    expect(vietnamLocal.getUTCHours()).toBe(7);
    expect(vietnamLocal.getUTCMinutes()).toBe(30);
  });

  it('timestamp no-offset HH:mm không seconds cũng hiểu theo giờ Việt Nam', () => {
    const parsed = parseVietnamTimestamp('2026-12-07 14:30');
    expect(parsed.toISOString()).toBe('2026-12-07T07:30:00.000Z');
  });

  it('giờ một chữ số parse cùng kết quả với giờ hai chữ số (CR-014)', () => {
    expect(parseVietnamTimestamp('2026-12-08 8:28').getTime())
      .toBe(parseVietnamTimestamp('2026-12-08 08:28').getTime());
    expect(parseVietnamTimestamp('2026-12-08 8:28').toISOString()).toBe('2026-12-08T01:28:00.000Z');
  });

  it('timestamp ISO với Z được parse nguyên bản', () => {
    const d = parseVietnamTimestamp('2026-12-07T07:30:00Z');
    expect(d.getUTCHours()).toBe(7);
    expect(d.getUTCMinutes()).toBe(30);
  });

  it('ném lỗi đối với chuỗi không phải timestamp', () => {
    expect(() => parseVietnamTimestamp('not-a-date')).toThrow();
  });
});

describe('comparator sort', () => {
  const rows = [
    { sheet_updated_at: '2026-12-07 10:00:00', added_date: '2026-12-01', id: 'b' },
    { sheet_updated_at: '2026-12-07 12:00:00', added_date: '2026-12-01', id: 'a' },
    { sheet_updated_at: '2026-12-07 12:00:00', added_date: '2026-12-02', id: 'c' },
    { sheet_updated_at: '2026-12-07 12:00:00', added_date: '2026-12-02', id: 'a' },
  ];

  it('mặc định sort mới nhất trước theo sheet_updated_at', () => {
    const sorted = sortSolutions(rows);
    expect(sorted.map((r) => r.id)).toEqual(['a', 'c', 'a', 'b']);
  });

  it('tie-break theo added_date mới nhất trước', () => {
    const tied = [
      { sheet_updated_at: '2026-12-07 12:00:00', added_date: '2026-12-01', id: 'x' },
      { sheet_updated_at: '2026-12-07 12:00:00', added_date: '2026-12-02', id: 'y' },
    ];
    expect(sortSolutions(tied).map((r) => r.id)).toEqual(['y', 'x']);
  });

  it('tie-break cuối cùng theo id tăng dần (ổn định)', () => {
    const tied = [
      { sheet_updated_at: '2026-12-07 12:00:00', added_date: '2026-12-02', id: 'z' },
      { sheet_updated_at: '2026-12-07 12:00:00', added_date: '2026-12-02', id: 'a' },
    ];
    expect(sortSolutions(tied).map((r) => r.id)).toEqual(['a', 'z']);
  });

  it('hướng oldest (asc) đảo ngược sheet_updated_at và added_date', () => {
    const comp = makeSolutionComparator('asc');
    expect(comp(rows[0], rows[1])).toBeLessThan(0);
  });
});

describe('slug normalization', () => {
  it('chuyển tiêu đề thành slug', () => {
    expect(normalizeSlug('AI Solutions Hub')).toBe('ai-solutions-hub');
    expect(normalizeSlug('  Hello   World  ')).toBe('hello-world');
    expect(normalizeSlug('Tourism & F&B')).toBe('tourism-f-b');
  });

  it('isValidSlug nhận slug chuẩn và từ chối slug không chuẩn', () => {
    expect(isValidSlug('ai-solutions-hub')).toBe(true);
    expect(isValidSlug('ai')).toBe(true);
    expect(isValidSlug('-ai')).toBe(false);
    expect(isValidSlug('AI')).toBe(false);
    expect(isValidSlug('ai_')).toBe(false);
  });
});

describe('status transition', () => {
  const base = {
    currentStatus: 'new' as const,
    currentVersion: 1,
    nextStatus: 'archive' as const,
    nextVersion: 2,
  };

  it('cho phép new → archive khi version tăng 1', () => {
    const result = transitionStatus(base);
    expect(result.allowed).toBe(true);
    expect(result.context?.currentStatus).toBe('archive');
    expect(result.context?.currentVersion).toBe(2);
  });

  it('từ chối archive → new (ARCHIVED_STATUS_LOCKED)', () => {
    const result = canTransition({
      ...base,
      currentStatus: 'archive',
      nextStatus: 'new',
      nextVersion: 2,
    });
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('ARCHIVED_STATUS_LOCKED');
  });

  it('từ chối version không tăng (STATUS_VERSION_CONFLICT)', () => {
    const result = canTransition({ ...base, nextVersion: 1 });
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('STATUS_VERSION_CONFLICT');
  });
});
