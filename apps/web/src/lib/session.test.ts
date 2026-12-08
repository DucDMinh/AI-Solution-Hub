import { afterEach, describe, expect, it } from 'vitest';
import { clearSession, getSession, isAuthenticated, logout } from './session';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('session helper', () => {
  it('getSession uses /api/auth/session + credentials include; no Bearer', async () => {
    let observedInit: RequestInit | undefined;
    let observedUrl = '';
    globalThis.fetch = async (input, init) => {
      observedUrl = String(input);
      observedInit = init;
      return new Response(JSON.stringify({ data: { authenticated: true, user: { username: 'admin' } } }), { status: 200 });
    };
    expect(await getSession()).toEqual({ authenticated: true, user: { username: 'admin' } });
    expect(observedUrl).toBe('/api/auth/session');
    expect(observedInit?.credentials).toBe('include');
    expect(new Headers(observedInit?.headers).get('Authorization')).toBeNull();
  });

  it('isAuthenticated maps session', async () => {
    globalThis.fetch = async () => new Response(JSON.stringify({ data: { authenticated: false, user: null } }), { status: 200 });
    expect(await isAuthenticated()).toBe(false);
  });

  it('logout + clearSession call logout endpoint with credentials', async () => {
    let called = false;
    globalThis.fetch = async (_input, init) => {
      called = true;
      expect(init?.method).toBe('POST');
      expect(init?.credentials).toBe('include');
      return new Response(null, { status: 204 });
    };
    await logout();
    expect(called).toBe(true);
    called = false;
    await clearSession();
    expect(called).toBe(true);
  });
});
