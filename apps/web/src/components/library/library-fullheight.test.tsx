import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { findPanel, panelFor, resetState, row, setLocation, shell, stubApi, stubWide, titleLink } from './quick-view.fixture';

const url = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(url.search), useRouter: () => ({ push: vi.fn() }), usePathname: () => '/' }));

afterEach(() => {
  url.search = '';
  resetState();
});

function open(variant: 'home' | 'library', search = '') {
  url.search = search;
  setLocation(variant, search);
  return render(shell(variant));
}

const toolbar = () => screen.getByRole('region', { name: 'Tìm kiếm và lọc giải pháp' });

it('CR-073: bảng xem nhanh là con của khối chung với banner, thanh lọc và kết quả, không nằm trong tabpanel', async () => {
  stubWide(true);
  stubApi([row(1), row(2)]);
  open('home');
  const panel = await findPanel('Bài 1');
  const layout = panel.parentElement!;
  expect(layout.className).toContain('xl:flex');
  expect(layout.contains(screen.getByRole('heading', { name: 'AI Solutions Hub' }))).toBe(true);
  expect(layout.contains(toolbar())).toBe(true);
  expect(layout.contains(screen.getByRole('tabpanel'))).toBe(true);
  expect(screen.getByRole('tabpanel').contains(panel)).toBe(false);
});

it('CR-073: Thư viện cũng xếp bảng cạnh cả màn (tiêu đề và thanh lọc cùng cột trái)', async () => {
  stubWide(true);
  stubApi([row(1), row(2)]);
  open('library');
  fireEvent.click(await titleLink('Bài 1'));
  const panel = await findPanel('Bài 1');
  const layout = panel.parentElement!;
  expect(layout.contains(screen.getByRole('heading', { name: 'Thư viện giải pháp', level: 1 }))).toBe(true);
  expect(layout.contains(toolbar())).toBe(true);
  expect(screen.getByRole('tabpanel').contains(panel)).toBe(false);
});

it('CR-073: từ xl bảng neo mép phải, đầu ngang topbar, chạy tới đáy; không bo góc, không viền 4 phía', async () => {
  stubWide(true);
  stubApi([row(1)]);
  open('home');
  const classes = (await findPanel('Bài 1')).className.split(/\s+/);
  for (const token of ['xl:sticky', 'xl:-mt-6', 'xl:-mr-5', 'xl:-mb-14', 'xl:top-[71px]', 'xl:h-[calc(100dvh-71px)]', 'xl:w-[21.5625rem]', 'xl:shrink-0']) {
    expect(classes).toContain(token);
  }
  expect(classes.some((token) => token.startsWith('xl:rounded'))).toBe(false);
  expect(classes).not.toContain('xl:border');
});

it('CR-073: từ xl bảng nền trắng, viền đậm và bóng đổ sang trái; dưới xl giữ nền, viền và bóng cũ', async () => {
  stubWide(true);
  stubApi([row(1)]);
  open('home');
  const classes = (await findPanel('Bài 1')).className.split(/\s+/);
  for (const token of ['bg-surface-soft', 'border-line', 'shadow-md', 'xl:bg-surface', 'xl:border-line-strong', 'xl:shadow-[-10px_0_28px_rgba(40,40,130,0.12)]']) {
    expect(classes).toContain(token);
  }
  expect(classes).not.toContain('xl:shadow-xs');
});

it('CR-073: số liệu Home đổi cột theo container (cột trái), không còn theo viewport', async () => {
  stubWide(true);
  stubApi([row(1)]);
  open('home');
  await findPanel('Bài 1');
  const stats = (await screen.findByRole('link', { name: /Danh sách rút gọn/ })).closest('ul')!;
  expect(stats.className).toContain('@min-[45rem]:grid-cols-4');
  expect(stats.className).toContain('@min-[30rem]:grid-cols-2');
  expect(stats.className).not.toContain('min-[1101px]');
  expect(stats.closest('[class~="@container"]')).not.toBeNull();
});

it('CR-073: nút Rút gọn trong bảng (holdFocus) vẫn được nhớ khi bài rời danh sách, focus không rơi về body', async () => {
  stubWide(true);
  stubApi([row(1, { isShortlisted: true, feasibility: 'feasible' }), row(2, { feasibility: 'feasible' })]);
  open('library', 'feasibility=feasible');
  fireEvent.click(await titleLink('Bài 1'));
  const panel = await findPanel('Bài 1');
  const shortlist = within(panel).getByRole('button', { name: 'Đã trong danh sách' });
  shortlist.focus();
  expect(document.activeElement).toBe(shortlist);
  fireEvent.click(shortlist);
  await waitFor(() => expect(panelFor('Bài 1')).toBeNull());
  await waitFor(() => expect(screen.queryByRole('link', { name: 'Xem chi tiết: Bài 1' })).toBeNull());
  expect(document.activeElement).not.toBe(document.body);
  expect(toolbar().contains(document.activeElement)).toBe(true);
});
