import { fireEvent, screen } from '@testing-library/react';

/**
 * Mở hàng bộ lọc còn lại (nút phễu, R-21) trước khi thao tác với select, khoảng ngày hoặc chip Trạng thái.
 * Idempotent: hàng đã mở sẵn (URL có bộ lọc ẩn) thì không bấm lại, kẻo đóng nó.
 */
export function openFilterRow() {
  const funnel = screen.getByRole('button', { name: 'Bộ lọc' });
  if (funnel.getAttribute('aria-expanded') !== 'true') fireEvent.click(funnel);
}
