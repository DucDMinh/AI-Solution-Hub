import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { mockSolutions } from '@/lib/solutions-fixture';
import { PortfolioScreen } from './portfolio-screen';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const base = { ...mockSolutions[0], feasibility: 'feasible', status: 'new', internalNote: 'BÍ MẬT NỘI BỘ' };

function stubList(data: unknown[]) {
  vi.stubGlobal('fetch', vi.fn(async (path: string) =>
    path.startsWith('/api/tags') ? json({ data: [] }) : json({ data, pagination: { totalPages: 1 } }),
  ));
}

describe('PortfolioScreen', () => {
  it('chọn tất cả, bỏ archive, in không kèm ghi chú nội bộ', async () => {
    const print = vi.fn();
    vi.stubGlobal('print', print);
    stubList([base, { ...base, id: 'old', title: 'Đã lưu trữ', status: 'archive' }]);
    render(<PortfolioScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Chọn tất cả' }));
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 3, name: base.title })).toBeTruthy();
    expect(screen.queryByText('BÍ MẬT NỘI BỘ')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'In / Lưu PDF' }));
    expect(print).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ chọn tất cả' }));
    expect(screen.queryByRole('heading', { level: 3 })).toBeNull();
  });

  it('empty khi không có giải pháp khả thi', async () => {
    stubList([]);
    render(<PortfolioScreen />);
    expect(await screen.findByRole('heading', { name: 'Chưa có giải pháp khả thi' })).toBeTruthy();
  });

  it('lỗi tải có Thử lại', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: { code: 'INTERNAL_ERROR', message: 'x' } }, 500)));
    render(<PortfolioScreen />);
    expect(await screen.findByRole('button', { name: 'Thử lại' })).toBeTruthy();
  });
});
