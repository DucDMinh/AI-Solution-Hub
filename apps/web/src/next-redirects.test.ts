// @vitest-environment node
import { unstable_getResponseFromNextConfig } from 'next/experimental/testing/server';
import { describe, expect, it } from 'vitest';
import nextConfig from '../next.config';

const ORIGIN = 'http://localhost:3000';

const respond = (path: string) => unstable_getResponseFromNextConfig({ url: `${ORIGIN}${path}`, nextConfig });

const locationOf = (response: Response) => new URL(response.headers.get('location')!);

describe('link danh sách cũ /?cờ → /solutions (next.config, CR-068)', () => {
  it.each([
    '/?shortlisted=1',
    '/?liked=1',
    '/?read=1',
    '/?shortlisted=true',
    '/?liked=true',
    '/?read=true',
    '/?read=1&liked=1&shortlisted=true',
    '/?shortlisted=0&liked=1',
    '/?search=camera&domain=ai&shortlisted=1&page=2',
    '/?read=1&sort=oldest&page=3&pageSize=15',
  ])('%s redirect tạm thời (307) và giữ nguyên query', async (path) => {
    const response = await respond(path);
    expect(response.status).toBe(307);
    expect(locationOf(response).pathname).toBe('/solutions');
    expect(locationOf(response).search).toBe(new URL(path, ORIGIN).search);
  });

  it.each([
    '/',
    '/?domain=x',
    '/?status=archive',
    '/?shortlisted=0',
    '/?shortlisted=10',
    '/?liked=untrue',
    '/?read=truex',
    '/solutions',
    '/solutions?liked=1',
    '/solutions/abc?read=1',
  ])('%s không bị redirect', async (path) => {
    const response = await respond(path);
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
