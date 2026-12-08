// @vitest-environment node
import { unstable_getResponseFromNextConfig } from 'next/experimental/testing/server';
import { describe, expect, it } from 'vitest';
import nextConfig from '../next.config';

const ORIGIN = 'http://localhost:3000';

const respond = (path: string) => unstable_getResponseFromNextConfig({ url: `${ORIGIN}${path}`, nextConfig });

const locationOf = (response: Response) => new URL(response.headers.get('location')!);

describe('redirect /solutions → / (next.config)', () => {
  it('redirect tạm thời (307) và giữ nguyên query', async () => {
    const response = await respond('/solutions?shortlisted=1&domain=ai');
    expect(response.status).toBe(307);
    expect(locationOf(response).pathname).toBe('/');
    expect(locationOf(response).search).toBe('?shortlisted=1&domain=ai');
  });

  it('không đụng trang chi tiết /solutions/:id', async () => {
    const response = await respond('/solutions/a?sort=oldest');
    expect(response.headers.get('location')).toBeNull();
  });
});

describe('đường dẫn đăng nhập cũ → / (next.config)', () => {
  it.each(['/login', '/account'])('%s redirect tạm thời (307) về /', async (path) => {
    const response = await respond(path);
    expect(response.status).toBe(307);
    expect(locationOf(response).pathname).toBe('/');
  });
});
