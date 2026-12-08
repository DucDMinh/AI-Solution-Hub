import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createDb } from '../client';

describe('@aih/db client', () => {
  const originalDbUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    delete process.env.DATABASE_URL;
  });

  afterEach(() => {
    process.env.DATABASE_URL = originalDbUrl;
  });

  it('createDb() ném khi DATABASE_URL thiếu (fail-fast)', () => {
    expect(() => createDb()).toThrow('DATABASE_URL');
  });

  it('không ném khi chỉ import module (cho phép typecheck/lint không có DB)', () => {
    // Import đã thành công ở đầu file; chỉ tạo pool khi gọi createDb.
    expect(typeof createDb).toBe('function');
  });
});

describe('kiểu DATE', () => {
  it('trả nguyên chuỗi YYYY-MM-DD, không đổi sang Date theo múi giờ máy', async () => {
    const { types } = await import('pg');
    await import('../client');
    expect(types.getTypeParser(types.builtins.DATE)('2026-10-15')).toBe('2026-10-15');
  });
});
