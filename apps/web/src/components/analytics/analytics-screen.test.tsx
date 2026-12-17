import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { mockSolutions } from '@/lib/solutions-fixture';
import { AnalyticsScreen } from './analytics-screen';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe('AnalyticsScreen', () => {
  it('lặp hết trang, thanh dẫn tới thư viện kèm filter', async () => {
    const fetchMock = vi.fn(async (path: string) => {
      if (path.startsWith('/api/tags')) return json({ data: [] });
      const first = path.endsWith('&page=1');
      const solutions = mockSolutions.map((solution, index) => ({ ...solution, isRead: index === 0 }));
      return json({ data: first ? solutions.slice(0, 5) : solutions.slice(5), pagination: { totalPages: 2 } });
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<AnalyticsScreen />);
    const bar = await screen.findByRole('link', { name: /^Phần mềm/ });
    expect(bar.getAttribute('href')).toBe('/solutions?techType=software');
    expect(screen.getByText('Tổng số giải pháp').parentElement?.textContent).toContain('8');
    expect(fetchMock.mock.calls.some(([path]) => path.endsWith('&page=2'))).toBe(true);
    expect(fetchMock.mock.calls.every(([path]) => !new URL(path, 'http://localhost').searchParams.has('read'))).toBe(true);
  });

  it('empty và lỗi', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ data: [], pagination: { totalPages: 0 } })));
    render(<AnalyticsScreen />);
    expect(await screen.findByRole('heading', { name: 'Chưa có dữ liệu để phân tích' })).toBeTruthy();
    cleanup();
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: { code: 'INTERNAL_ERROR', message: 'x' } }, 500)));
    render(<AnalyticsScreen />);
    expect(await screen.findByRole('button', { name: 'Thử lại' })).toBeTruthy();
  });
});
