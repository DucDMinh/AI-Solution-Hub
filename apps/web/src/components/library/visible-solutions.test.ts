import { describe, expect, it } from 'vitest';
import { mockSolutions } from '@/lib/solutions-fixture';
import { keepsInReadScope } from './visible-solutions';

const read = { ...mockSolutions[0], isRead: true };
const unread = { ...mockSolutions[0], isRead: false };

describe('keepsInReadScope', () => {
  it('trang chủ (chưa đọc) ẩn bài đã đọc', () => {
    expect(keepsInReadScope(read, 'false')).toBe(false);
    expect(keepsInReadScope(unread, 'false')).toBe(true);
  });

  it('Đã đọc ẩn bài chưa đọc', () => {
    expect(keepsInReadScope(unread, 'true')).toBe(false);
    expect(keepsInReadScope(read, 'true')).toBe(true);
  });

  it('Đã thích và Shortlist (không có phạm vi đọc) không ẩn bài nào', () => {
    expect(keepsInReadScope(read, undefined)).toBe(true);
    expect(keepsInReadScope(unread, undefined)).toBe(true);
  });
});
