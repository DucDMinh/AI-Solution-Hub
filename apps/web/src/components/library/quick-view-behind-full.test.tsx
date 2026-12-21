import * as React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { FullViewProvider, useFullView } from '@/components/detail/full-view-context';
import { closeByX, findPanel, resetState, row, setLocation, shell, stubApi, stubWide, titleLink } from './quick-view.fixture';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(''),
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/solutions',
}));

afterEach(resetState);

/** Giả bảng xem đầy đủ: bật/tắt cờ mở của slot `@full` như SlotFullView làm. */
function FullViewToggle() {
  const { slotMounted, setSlotMounted } = useFullView();
  return <button type="button" onClick={() => setSlotMounted(!slotMounted)}>đổi bảng đầy đủ</button>;
}

function mount() {
  setLocation('library');
  return render(<FullViewProvider><FullViewToggle />{shell('library')}</FullViewProvider>);
}

const toggleFull = () => fireEvent.click(screen.getByRole('button', { name: 'đổi bảng đầy đủ' }));
const backdrop = () => screen.queryByTestId('quick-view-backdrop');

it('dưới xl: bảng đầy đủ mở thì xem nhanh (z-15, nền inert) rút khỏi màn hình và cây a11y, đóng bảng đầy đủ thì hiện lại nguyên trạng', async () => {
  stubWide(false);
  stubApi([row(1)]);
  mount();
  fireEvent.click(await titleLink('Bài 1'));
  const panel = await findPanel('Bài 1');
  expect(panel.getAttribute('aria-hidden')).toBeNull();
  expect(panel.className).not.toContain('invisible');

  toggleFull();
  // Còn mount (giữ cuộn, trạng thái) nhưng không vẽ, không bấm được, không là hộp thoại modal thứ hai.
  const hidden = document.querySelector<HTMLElement>('aside[data-quick-view]')!;
  expect(hidden).toBe(panel);
  expect(hidden.getAttribute('aria-hidden')).toBe('true');
  expect(hidden.className).toContain('invisible');
  expect(screen.queryByRole('dialog', { name: 'Xem nhanh: Bài 1' })).toBeNull();
  expect(backdrop()?.className).toContain('invisible');

  toggleFull();
  const back = await findPanel('Bài 1');
  expect(back).toBe(panel);
  expect(back.getAttribute('aria-hidden')).toBeNull();
  expect(back.className).not.toContain('invisible');
  expect(backdrop()?.className).not.toContain('invisible');
  closeByX();
  expect(document.querySelector('aside[data-quick-view]')).toBeNull();
});

it('từ xl: bảng xem nhanh nằm cạnh danh sách, dưới lớp phủ của bảng đầy đủ, không bị ẩn', async () => {
  stubWide(true);
  stubApi([row(1)]);
  mount();
  fireEvent.click(await titleLink('Bài 1'));
  const panel = await findPanel('Bài 1');
  toggleFull();
  expect(panel.getAttribute('aria-hidden')).toBeNull();
  expect(panel.className).not.toContain('invisible');
});
