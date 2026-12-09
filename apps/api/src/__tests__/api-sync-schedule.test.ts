// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../app.ts';
import { createMockPool, emptyResult } from './mock-pool.ts';

const jobId = 'crn-0123456789abcdefghij';
const endpoint = '/api/sync/schedule';
const renderUrl = `https://api.render.com/v1/services/${jobId}`;
const origin = 'https://app.example.test';
const proposed = { times: ['22:35', '08:35', '01:35'] };
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
const service = (schedule: string, id = jobId, type = 'cron_job') =>
  json({ id, type, serviceDetails: { schedule }, sensitive: 'provider-private' });

async function inject(method: 'GET' | 'PATCH', payload?: object, requestOrigin = origin) {
  const { pool } = createMockPool(() => emptyResult());
  const app = await buildApp({ pool });
  try {
    return await app.inject({ method, url: endpoint, payload, headers: { origin: requestOrigin } });
  } finally {
    await app.close();
  }
}

describe('Lịch đồng bộ Render', () => {
  const fetcher = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetcher.mockReset();
    vi.stubGlobal('fetch', fetcher);
    vi.stubEnv('APP_ORIGIN', origin);
    vi.stubEnv('RENDER_SYNC_CRON_ID', jobId);
    vi.stubEnv('RENDER_API_KEY', 'private-render-key');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('đọc lịch thực tế từ đúng Cron Job và đổi giờ qua ngày', async () => {
    fetcher.mockResolvedValueOnce(service('35 18,15,1 * * *'));
    const response = await inject('GET');
    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.json()).toEqual({ data: { times: ['01:35', '08:35', '22:35'] } });
    expect(fetcher).toHaveBeenCalledWith(renderUrl, expect.objectContaining({
      method: 'GET',
      headers: { Authorization: 'Bearer private-render-key' },
      redirect: 'error',
      signal: expect.any(AbortSignal),
    }));
  });

  it('gửi duy nhất trường schedule rồi đọc lại lịch đã lưu, chấp nhận thứ tự UTC tương đương', async () => {
    fetcher.mockResolvedValueOnce(service('15 1,7,13 * * *'));
    fetcher.mockResolvedValueOnce(new Response(null, { status: 204 }));
    fetcher.mockResolvedValueOnce(service('35 18,1,15 * * *'));
    const response = await inject('PATCH', proposed);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ data: { times: ['01:35', '08:35', '22:35'] } });
    expect(fetcher.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([
      [renderUrl, 'GET'], [renderUrl, 'PATCH'], [renderUrl, 'GET'],
    ]);
    expect(JSON.parse(String(fetcher.mock.calls[1]?.[1]?.body))).toEqual({
      serviceDetails: { schedule: '35 1,15,18 * * *' },
    });
  });

  it.each([
    { times: ['03:35', '08:36', '22:35'] },
    { times: ['03:35', '03:35', '22:35'] },
    { times: ['24:35', '08:35', '22:35'] },
    { times: ['3:35', '08:35', '22:35'] },
    { times: ['03:35', '08:35'] },
  ])('từ chối giờ sai, trùng giờ hoặc phút khác trước khi gọi Render: $times', async ({ times }) => {
    const response = await inject('PATCH', { times });
    expect(response.statusCode).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('chặn Origin khác và không cho chọn Cron Job từ payload', async () => {
    expect((await inject('PATCH', proposed, 'https://other.example.test')).statusCode).toBe(403);
    expect((await inject('PATCH', { ...proposed, id: 'different-job' })).statusCode).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('trả không khả dụng khi thiếu cấu hình backend', async () => {
    vi.stubEnv('RENDER_API_KEY', '');
    const response = await inject('GET');
    expect(response.statusCode).toBe(503);
    expect(response.json().error.code).toBe('SYNC_SCHEDULE_NOT_CONFIGURED');
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each([
    ['wrong-id', 'cron_job'],
    [jobId, 'web_service'],
  ])('từ chối cập nhật khi response sai job hoặc sai loại', async (id, type) => {
    fetcher.mockResolvedValueOnce(service('15 1,7,13 * * *', id, type));
    const response = await inject('PATCH', proposed);
    expect(response.statusCode).toBe(502);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('không báo thành công khi Render nhận PATCH nhưng đọc lại không khớp', async () => {
    fetcher.mockResolvedValueOnce(service('15 1,7,13 * * *'));
    fetcher.mockResolvedValueOnce(json({}));
    fetcher.mockResolvedValueOnce(service('15 1,7,13 * * *'));
    const response = await inject('PATCH', proposed);
    expect(response.statusCode).toBe(502);
    expect(response.json().error.code).toBe('SYNC_SCHEDULE_UNCONFIRMED');
  });

  it('không chuyển lỗi hoặc credential của Render vào response', async () => {
    fetcher.mockResolvedValueOnce(json({ message: 'provider-private private-render-key' }, 401));
    const response = await inject('GET');
    expect(response.statusCode).toBe(502);
    expect(response.body).not.toContain('provider-private');
    expect(response.body).not.toContain('private-render-key');
  });
});
