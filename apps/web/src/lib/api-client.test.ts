import { afterEach, describe, expect, it } from 'vitest';
import { ApiError, apiRequest } from './api-client';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('api-client', () => {
  it('reads { data } envelope + sends credentials + Content-Type for body', async () => {
    let observedInit: RequestInit | undefined;
    globalThis.fetch = async (_input, init) => {
      observedInit = init;
      return new Response(JSON.stringify({ data: { ok: true } }), { status: 200 });
    };
    const result = await apiRequest<{ ok: boolean }>('/api/test', { method: 'POST', body: '{}' });
    expect(result).toEqual({ ok: true });
    expect(observedInit?.credentials).toBe('include');
    expect(new Headers(observedInit?.headers).get('Content-Type')).toBe('application/json');
  });

  it('maps { error } to ApiError with code/message/status/details', async () => {
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ error: { code: 'VALIDATION_ERROR', message: 'Sai', details: { field: 'id' } } }), { status: 400 });
    await expect(apiRequest('/api/test')).rejects.toMatchObject({
      name: 'ApiError',
      code: 'VALIDATION_ERROR',
      status: 400,
      details: { field: 'id' },
    });
    await expect(apiRequest('/api/test')).rejects.toBeInstanceOf(ApiError);
  });

  it('rejects invalid success envelope', async () => {
    globalThis.fetch = async () => new Response(JSON.stringify({ ok: true }), { status: 200 });
    await expect(apiRequest('/api/test')).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
      message: 'Phản hồi không đúng định dạng {data}.',
    });
  });

  it('accepts 204 without parsing body', async () => {
    globalThis.fetch = async () => new Response(null, { status: 204 });
    await expect(apiRequest('/api/test', { method: 'POST' })).resolves.toBeUndefined();
  });
});
