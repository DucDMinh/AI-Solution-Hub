import { describe, it, expect } from 'vitest';
import { NewsGroupKeySchema, NewsResponseSchema, NewsRowSchema, NewsSyncResultSchema } from '../index';

const row = {
  position: 2,
  updatedOn: '2026-12-09',
  provider: 'Runware API',
  model: 'FLUX.2 [klein] 4B',
  kind: 'API Pricing',
  priceMain: '0.0011',
  priceSecondary: null,
  costEstimate: 'N/A',
  offer: '',
  note: '',
  source: 'Runware Alternative',
};

describe('contracts news', () => {
  it('NewsGroupKeySchema chỉ nhận image | chat', () => {
    expect(NewsGroupKeySchema.parse('image')).toBe('image');
    expect(NewsGroupKeySchema.parse('chat')).toBe('chat');
    expect(NewsGroupKeySchema.safeParse('video').success).toBe(false);
  });

  it('NewsRowSchema parse dòng có giá chuỗi, N/A và cột phụ null', () => {
    const parsed = NewsRowSchema.parse(row);
    expect(parsed.priceMain).toBe('0.0011');
    expect(parsed.priceSecondary).toBeNull();
    expect(parsed.costEstimate).toBe('N/A');
  });

  it('NewsRowSchema từ chối ngày sai định dạng và thiếu trường bắt buộc', () => {
    expect(NewsRowSchema.safeParse({ ...row, updatedOn: '9/12/2026' }).success).toBe(false);
    expect(NewsRowSchema.safeParse({ ...row, model: undefined }).success).toBe(false);
  });

  it('NewsResponseSchema parse envelope hai nhóm + lastSyncedAt (kể cả null)', () => {
    const body = { groups: { image: [row], chat: [] }, lastSyncedAt: '2026-12-09T01:00:00.000Z' };
    expect(NewsResponseSchema.parse({ data: body }).data.groups.image).toHaveLength(1);
    expect(NewsResponseSchema.parse({ data: { ...body, lastSyncedAt: null } }).data.lastSyncedAt).toBeNull();
    expect(NewsResponseSchema.safeParse({ data: { groups: { image: [] }, lastSyncedAt: null } }).success).toBe(false);
  });

  it('NewsSyncResultSchema nhận success | failed | skipped và từ chối trạng thái lạ / số âm', () => {
    for (const status of ['success', 'failed', 'skipped'] as const) {
      expect(NewsSyncResultSchema.parse({ status, totalRows: 25, importedRows: 25, errorMessage: null }).status).toBe(status);
    }
    expect(NewsSyncResultSchema.parse({ status: 'failed', totalRows: 0, importedRows: 0, errorMessage: 'Đọc tab thất bại' }).errorMessage).toBe('Đọc tab thất bại');
    expect(NewsSyncResultSchema.safeParse({ status: 'running', totalRows: 0, importedRows: 0, errorMessage: null }).success).toBe(false);
    expect(NewsSyncResultSchema.safeParse({ status: 'success', totalRows: -1, importedRows: 0, errorMessage: null }).success).toBe(false);
  });
});
