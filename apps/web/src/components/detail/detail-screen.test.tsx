import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PicksProvider } from '@/components/layout/picks-provider';
import { mockSolutions } from '@/lib/mock-adapter';
import { DetailScreen } from './detail-screen';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function renderDetail(detail: () => Response, query = '') {
  vi.stubGlobal('fetch', vi.fn(async (path: string) => (path.includes('shortlisted=true') ? json({ data: [] }) : detail())));
  render(
    <PicksProvider>
      <DetailScreen id="s1" query={query} />
    </PicksProvider>,
  );
}

describe('DetailScreen', () => {
  it('prev/next giữ ngữ cảnh query, hết danh sách thì disable', async () => {
    renderDetail(() => json({ data: mockSolutions[0], previousId: null, nextId: 's2' }), '?sort=oldest');
    expect((await screen.findByRole('link', { name: 'Giải pháp sau' })).getAttribute('href')).toBe('/solutions/s2?sort=oldest');
    expect(screen.queryByRole('link', { name: 'Giải pháp trước' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Về Thư viện' }).getAttribute('href')).toBe('/?sort=oldest');
  });

  it('ảnh lỗi → fallback', async () => {
    const solution = { ...mockSolutions[0], imageUrl: 'https://example.com/hong.jpg' };
    renderDetail(() => json({ data: solution, previousId: null, nextId: null }));
    fireEvent.error(await screen.findByRole('img', { name: solution.title }));
    expect(screen.getByRole('img', { name: `Chưa có ảnh: ${solution.title}` })).toBeTruthy();
  });

  it('404 → trạng thái không tìm thấy', async () => {
    renderDetail(() => json({ error: { code: 'SOLUTION_NOT_FOUND', message: 'x' } }, 404));
    expect(await screen.findByRole('heading', { name: 'Không tìm thấy giải pháp' })).toBeTruthy();
  });
});
