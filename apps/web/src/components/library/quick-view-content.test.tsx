import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { findPanel, resetState, row, setLocation, shell, stubApi, stubWide, titleLink } from './quick-view.fixture';

const url = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(url.search), useRouter: () => ({ push: vi.fn() }) }));

afterEach(() => {
  url.search = '';
  resetState();
});

function open(variant: 'home' | 'library', search = '') {
  url.search = search;
  setLocation(variant, search);
  return render(shell(variant));
}

it('hardware có thì hiện "Phần cứng" ở cả lưới và danh sách; không có thì không hiện', async () => {
  stubWide(false);
  stubApi([row(1, { hardware: 'Camera 4K' }), row(2)]);
  open('library');
  fireEvent.click(await titleLink('Bài 1'));
  expect(within(await findPanel('Bài 1')).getByText('Phần cứng')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Đóng xem nhanh' }));
  fireEvent.click(await titleLink('Bài 2'));
  expect(within(await findPanel('Bài 2')).queryByText('Phần cứng')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Đóng xem nhanh' }));

  fireEvent.click(screen.getByRole('button', { name: 'Xem dạng danh sách' }));
  fireEvent.click(await titleLink('Bài 1'));
  expect(within(await findPanel('Bài 1')).getByText('Phần cứng')).toBeTruthy();
});

it('ảnh thiếu dùng placeholder; nguồn và năm triển khai rỗng thì ẩn; metrics rỗng thì hiện impact', async () => {
  stubWide(false);
  stubApi([row(1, { impact: 'Tiết kiệm 2 giờ' })]);
  open('library');
  fireEvent.click(await titleLink('Bài 1'));
  const panel = await findPanel('Bài 1');
  expect(within(panel).queryByRole('img', { name: 'Bài 1' })).toBeNull();
  expect(within(panel).getByRole('img', { name: 'Chưa có ảnh: Bài 1' })).toBeTruthy();
  expect(within(panel).queryByText('Năm triển khai')).toBeNull();
  expect(within(panel).queryByText('Nguồn')).toBeNull();
  expect(within(panel).getByText('Tiết kiệm 2 giờ')).toBeTruthy();
});

it('từ xl, khi bảng đứng cạnh lưới thì lưới theo auto-fill 262px; không có bảng thì giữ 3 cột', async () => {
  stubWide(true);
  stubApi([row(1), row(2)]);
  open('library');
  expect((await titleLink('Bài 1')).closest('ul')!.className).not.toContain('auto-fill');
  fireEvent.click(await titleLink('Bài 2'));
  await findPanel('Bài 2');
  expect((await titleLink('Bài 1')).closest('ul')!.className).toContain('auto-fill');
});
