import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { closeByX, findPanel, resetState, row, setLocation, shell, stubApi, stubWide, titleLink } from './quick-view.fixture';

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

// CR-069 — ảnh bìa Xem nhanh: Sheet thắng, thiếu Sheet thì ảnh tự lấy, nhãn chỉ hiện sau khi tải xong.
it('ảnh tự lấy làm bìa Xem nhanh và gắn nhãn sau khi tải; Sheet có ảnh thì bỏ qua ảnh tự lấy', async () => {
  const auto = 'https://source.example/og.jpg';
  const sheet = 'https://sheet.example/anh.jpg';
  stubWide(false);
  stubApi([row(1, { autoCoverUrl: auto }), row(2, { imageUrl: sheet, autoCoverUrl: auto })]);
  open('library');

  fireEvent.click(await titleLink('Bài 1'));
  const autoPanel = await findPanel('Bài 1');
  const autoImage = within(autoPanel).getByRole('img', { name: 'Bài 1' });
  expect(autoImage.getAttribute('src')).toBe(auto);
  expect(within(autoPanel).queryByText('Ảnh từ nguồn')).toBeNull();
  fireEvent.load(autoImage);
  expect(within(autoPanel).getByText('Ảnh từ nguồn')).toBeTruthy();
  // Ảnh tự lấy lỗi → placeholder, mất nhãn (không rơi về ảnh khác).
  fireEvent.error(within(autoPanel).getByRole('img', { name: 'Bài 1' }));
  expect(within(autoPanel).getByRole('img', { name: 'Chưa có ảnh: Bài 1' })).toBeTruthy();
  expect(within(autoPanel).queryByText('Ảnh từ nguồn')).toBeNull();
  closeByX();

  fireEvent.click(await titleLink('Bài 2'));
  const sheetPanel = await findPanel('Bài 2');
  const sheetImage = within(sheetPanel).getByRole('img', { name: 'Bài 2' });
  expect(sheetImage.getAttribute('src')).toBe(sheet);
  fireEvent.load(sheetImage);
  expect(within(sheetPanel).queryByText('Ảnh từ nguồn')).toBeNull();
});
