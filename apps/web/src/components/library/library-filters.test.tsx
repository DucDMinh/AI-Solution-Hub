import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ToastProvider } from '@/components/common/toast-provider';
import { PicksProvider } from '@/components/layout/picks-provider';
import { mockSolutions } from '@/lib/solutions-fixture';
import { LibraryScreen } from './library-screen';

const url = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(url.search) }));

afterEach(() => {
  url.search = '';
  window.history.replaceState(null, '', '/');
  cleanup();
  vi.unstubAllGlobals();
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const groups = [
  { groupKey: 'domain', tags: [
    { id: 1, slug: 'tourism', displayLabel: 'Du lịch', count: 1 },
    { id: 2, slug: 'heritage', displayLabel: 'Di sản', count: 1 },
  ] },
  { groupKey: 'device_tag', tags: [{ id: null, slug: 'camera', displayLabel: 'Camera', count: 1 }] },
];
const solution = { ...mockSolutions[0], domain: 'tourism', metrics: 'a|b|c|d' };

function renderWith(fetchMock: ReturnType<typeof vi.fn>) {
  vi.stubGlobal('fetch', fetchMock);
  render(
    <ToastProvider>
      <PicksProvider>
        <LibraryScreen />
      </PicksProvider>
    </ToastProvider>,
  );
  return fetchMock;
}

function renderLibrary(patchStatus = 200) {
  const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
    if (init?.method === 'PATCH') {
      return patchStatus === 200 ? json({ data: solution }) : json({ error: { code: 'INTERNAL', message: 'x' } }, patchStatus);
    }
    if (path.startsWith('/api/tags')) return json({ data: groups });
    if (path.includes('shortlisted=true&pageSize=100')) return json({ data: [] });
    return json({ data: [solution], pagination: { total: 1 } });
  });
  return renderWith(fetchMock);
}

async function select(name: string, option: string) {
  const trigger = screen.getByRole('combobox', { name: `Lọc theo ${name}` });
  fireEvent.click(trigger);
  expect(trigger.getAttribute('aria-expanded')).toBe('true');
  fireEvent.click(await screen.findByRole('option', { name: option }));
}
const bookmark = () => screen.findByRole('button', { name: `Shortlist: ${solution.title}` }) as Promise<HTMLButtonElement>;

describe('Lọc thư viện', () => {
  it('chọn filter ghi lên URL và gửi API; bỏ từng điều kiện và xoá hết', async () => {
    const fetchMock = renderLibrary();
    await select('Lĩnh vực', 'Du lịch');
    await select('Thẻ', 'Camera');
    await select('Khả thi', 'Khả thi');
    expect(window.location.search).toBe('?domain=tourism&feasibility=feasible&tags=camera');
    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([path]) => path)).toContain('/api/solutions?domain=tourism&feasibility=feasible&tags=camera&pageSize=100&page=1'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ điều kiện Lĩnh vực: Du lịch' }));
    expect(window.location.search).toBe('?feasibility=feasible&tags=camera');
    fireEvent.click(screen.getByRole('button', { name: 'Xoá hết' }));
    expect(window.location.search).toBe('');
  });

  it('lọc thêm nhiều lĩnh vực và bỏ cả nhóm bằng lựa chọn tất cả', async () => {
    renderLibrary();
    await select('Lĩnh vực', 'Du lịch');
    await select('Lĩnh vực', 'Di sản');
    expect(window.location.search).toBe('?domain=tourism%2Cheritage');
    await select('Lĩnh vực', 'Lĩnh vực: tất cả');
    expect(window.location.search).toBe('');
  });

  it('khôi phục filter từ URL, bỏ giá trị enum lạ', async () => {
    url.search = 'shortlisted=1&status=bogus';
    window.history.replaceState(null, '', `/?${url.search}`);
    renderLibrary();
    expect(screen.getByRole('button', { name: 'Chỉ mục đã chọn' }).getAttribute('aria-pressed')).toBe('true');
    expect(window.location.search).toBe('?shortlisted=1');
  });

  it('link cũ ?shortlisted=true vẫn bật filter (chuẩn hoá về shortlisted=1)', async () => {
    url.search = 'shortlisted=true';
    window.history.replaceState(null, '', `/?${url.search}`);
    renderLibrary();
    expect(screen.getByRole('button', { name: 'Chỉ mục đã chọn' }).getAttribute('aria-pressed')).toBe('true');
    expect(window.location.search).toBe('?shortlisted=1');
  });

  it('bật/tắt filter Shortlist: URL shortlisted=1, API shortlisted=true, tắt thì tải lại đủ', async () => {
    const shortlistedOnly = { ...solution, id: 'short-1', title: 'Đã chọn', isShortlisted: true };
    const other = { ...solution, id: 'other-1', title: 'Chưa chọn' };
    const fetchMock = vi.fn(async (path: string) => {
      if (path.startsWith('/api/tags')) return json({ data: groups });
      if (path === '/api/solutions?shortlisted=true&pageSize=100') return json({ data: [shortlistedOnly] });
      if (path.includes('shortlisted=true')) return json({ data: [shortlistedOnly], pagination: { total: 1 } });
      return json({ data: [shortlistedOnly, other], pagination: { total: 2 } });
    });
    renderWith(fetchMock);
    const cards = () => screen.findAllByRole('link', { name: /^Chi tiết:/ });
    expect(await cards()).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'Chỉ mục đã chọn' }));
    expect(window.location.search).toBe('?shortlisted=1');
    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([path]) => path)).toContain('/api/solutions?shortlisted=true&pageSize=100&page=1'),
    );
    expect(await cards()).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Chỉ mục đã chọn' }));
    expect(window.location.search).toBe('');
    await waitFor(() => expect(fetchMock.mock.calls.map(([path]) => path).at(-1)).toBe('/api/solutions?pageSize=100&page=1'));
    expect(await cards()).toHaveLength(2);
  });

  it('card: nhãn domain, tối đa 3 metrics, nhóm theo status', async () => {
    renderLibrary();
    expect(await screen.findByRole('heading', { name: 'Mới', level: 2 })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Lưu trữ' })).toBeNull();
    expect(screen.getByRole('list', { name: 'Chỉ số' }).children).toHaveLength(3);
    await waitFor(() => expect(screen.getByText('Du lịch')).toBeTruthy());
  });
});

describe('Shortlist', () => {
  it('PATCH is_shortlisted', async () => {
    const fetchMock = renderLibrary();
    const button = await bookmark();
    await waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    const call = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH')!;
    expect(call[0]).toBe(`/api/solutions/${solution.id}/evaluation`);
    expect(JSON.parse(String(call[1]?.body))).toEqual({ is_shortlisted: true });
  });

  it('lỗi thì hoàn lại và báo', async () => {
    renderLibrary(500);
    const button = await bookmark();
    await waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);
    expect(await screen.findByText('Không lưu được shortlist. Thử lại sau.')).toBeTruthy();
    expect(button.getAttribute('aria-pressed')).toBe('false');
  });
});
