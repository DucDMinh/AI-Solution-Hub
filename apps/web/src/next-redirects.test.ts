// @vitest-environment node
import { unstable_getResponseFromNextConfig } from 'next/experimental/testing/server';
import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import nextConfig from '../next.config';
import { middleware } from './middleware';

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

  // Next chạy redirects() trước middleware, nên `next` là đích sau redirect.
  it('chưa đăng nhập → /login với next là đích sau redirect', async () => {
    const redirected = locationOf(await respond('/solutions?shortlisted=1'));
    const login = locationOf(middleware(new NextRequest(redirected)));
    expect(login.pathname).toBe('/login');
    expect(login.searchParams.get('next')).toBe('/?shortlisted=1');
  });
});
