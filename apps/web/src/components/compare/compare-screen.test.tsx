import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { PicksProvider } from '@/components/layout/picks-provider';
import { mockSolutions } from '@/lib/solutions-fixture';
import { CompareScreen, CompareTable } from './compare-screen';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const ids = [mockSolutions[0].id, mockSolutions[1].id];

describe('Compare', () => {
  it('empty khi chọn dưới 2', () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ data: [] })));
    render(
      <PicksProvider>
        <CompareScreen />
      </PicksProvider>,
    );
    expect(screen.getByRole('heading', { name: 'Chọn ít nhất 2 giải pháp để so sánh' })).toBeTruthy();
  });

  it('bảng đặt các giải pháp cạnh nhau', async () => {
    vi.stubGlobal('fetch', vi.fn(async (path: string) => {
      if (path.startsWith('/api/tags')) return json({ data: [] });
      return json({ data: mockSolutions.find((solution) => path.endsWith(solution.id)) });
    }));
    render(<CompareTable ids={ids} onRemove={() => {}} />);
    expect(await screen.findByRole('link', { name: mockSolutions[0].title })).toBeTruthy();
    expect(screen.getByRole('link', { name: mockSolutions[1].title })).toBeTruthy();
    expect(screen.getByRole('rowheader', { name: 'Hiệu quả' })).toBeTruthy();
  });

  it('lỗi tải có Thử lại', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: { code: 'INTERNAL_ERROR', message: 'x' } }, 500)));
    render(<CompareTable ids={ids} onRemove={() => {}} />);
    expect(await screen.findByRole('button', { name: 'Thử lại' })).toBeTruthy();
  });
});
