import { describe, it, expect } from 'vitest';
import {
  NewsClusterSchema,
  NewsClustersQuerySchema,
  NewsClustersResponseSchema,
  NewsDealSchema,
  NewsGroupKeySchema,
  NewsResponseSchema,
  NewsRowSchema,
  NewsSyncResultSchema,
} from '../index';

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

  it('NewsRowSchema nhận sourceUrl string hoặc null, và dòng cũ không có sourceUrl vẫn hợp lệ', () => {
    expect(NewsRowSchema.parse({ ...row, sourceUrl: 'https://example.com/a' }).sourceUrl).toBe('https://example.com/a');
    expect(NewsRowSchema.parse({ ...row, sourceUrl: null }).sourceUrl).toBeNull();
    expect(NewsRowSchema.parse(row).sourceUrl).toBeUndefined();
  });

  const deal = {
    position: 3,
    updatedOn: '2026-12-09',
    group: 'image',
    provider: 'Runware',
    name: 'Gói thử',
    originalPrice: '10',
    dealPrice: '5',
    saving: '50.0%',
    howTo: 'Đăng ký tài khoản',
    conditions: 'Đến 31/12',
    linkLabel: 'Mở ưu đãi',
    linkUrl: 'https://example.com/deal',
  };

  const cluster = {
    code: 'Cum tin #1',
    updatedOn: '2026-12-10',
    title: 'Cụm 1',
    imageSummary: 'Tóm tắt nhóm ảnh',
    chatSummary: 'Tóm tắt nhóm chat',
    digest: 'Bài tổng hợp',
    deals: [deal],
  };

  it('NewsDealSchema nhận linkUrl null, từ chối group lạ và thiếu trường bắt buộc', () => {
    expect(NewsDealSchema.parse({ ...deal, linkUrl: null }).linkUrl).toBeNull();
    expect(NewsDealSchema.safeParse({ ...deal, group: 'video' }).success).toBe(false);
    expect(NewsDealSchema.safeParse({ ...deal, name: undefined }).success).toBe(false);
  });

  it('NewsClusterSchema parse cụm hợp lệ, từ chối updatedOn DD/MM/YYYY và thiếu deals', () => {
    expect(NewsClusterSchema.parse(cluster).deals).toHaveLength(1);
    expect(NewsClusterSchema.safeParse({ ...cluster, updatedOn: '10/12/2026' }).success).toBe(false);
    expect(NewsDealSchema.safeParse({ ...deal, updatedOn: '10/12/2026' }).success).toBe(false);
    expect(NewsClusterSchema.safeParse({ ...cluster, deals: undefined }).success).toBe(false);
  });

  it('NewsClustersQuerySchema: page mặc định 1, pageSize mặc định 5, 0 và 101 bị từ chối', () => {
    expect(NewsClustersQuerySchema.parse({})).toEqual({ page: 1, pageSize: 5 });
    expect(NewsClustersQuerySchema.parse({ pageSize: '100' }).pageSize).toBe(100);
    expect(NewsClustersQuerySchema.safeParse({ pageSize: 0 }).success).toBe(false);
    expect(NewsClustersQuerySchema.safeParse({ pageSize: 101 }).success).toBe(false);
  });

  it('NewsClustersResponseSchema parse {data, pagination, lastSyncedAt} kể cả lastSyncedAt null, từ chối lastSyncedAt không phải ISO', () => {
    const pagination = { page: 1, pageSize: 5, total: 2, totalPages: 1 };
    const body = { data: [cluster], pagination, lastSyncedAt: '2026-12-10T02:30:00.000Z' };
    expect(NewsClustersResponseSchema.parse(body).data[0].code).toBe('Cum tin #1');
    expect(NewsClustersResponseSchema.parse({ ...body, lastSyncedAt: null }).lastSyncedAt).toBeNull();
    expect(NewsClustersResponseSchema.safeParse({ ...body, lastSyncedAt: '10/12/2026' }).success).toBe(false);
  });
});
