// @vitest-environment node
import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { config, middleware } from './middleware';

const request = (path: string, cookie?: string) =>
  new NextRequest(`http://localhost:3000${path}`, cookie ? { headers: { cookie } } : undefined);

describe('middleware', () => {
  it('chưa đăng nhập → /login kèm next', () => {
    const location = new URL(middleware(request('/solutions/a?sort=oldest')).headers.get('location')!);
    expect(location.pathname).toBe('/login');
    expect(location.searchParams.get('next')).toBe('/solutions/a?sort=oldest');
  });

  it('trang chủ không cần next', () => {
    expect(middleware(request('/')).headers.get('location')).toBe('http://localhost:3000/login');
  });

  it('có cookie session thì cho qua', () => {
    expect(middleware(request('/account', 'aih_session=abc')).headers.get('location')).toBeNull();
  });

  it('matcher bỏ qua login, api và asset', () => {
    const matcher = new RegExp(`^${config.matcher[0]}$`);
    expect(['/', '/account', '/solutions/a'].every((path) => matcher.test(path))).toBe(true);
    expect(['/login', '/api/auth/login', '/_next/static/x.js'].some((path) => matcher.test(path))).toBe(false);
  });
});
