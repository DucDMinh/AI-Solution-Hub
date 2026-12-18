// @vitest-environment jsdom
import * as React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CoverImage } from './cover-image';

afterEach(cleanup);

const solution = { id: 'first', title: 'Điều phối sự kiện và khách tham quan', techType: 'software' } as const;
const first = 'https://example.com/first.jpg';
const second = 'https://example.com/second.jpg';

describe('CoverImage', () => {
  it('giữ tỉ lệ và giới hạn nội dung thumbnail bằng chữ viết tắt của giải pháp', () => {
    const { rerender } = render(<CoverImage solution={solution} src={undefined} placeholderSize="row" />);
    const placeholder = screen.getByRole('img', { name: `Chưa có ảnh: ${solution.title}` });
    expect(placeholder.classList.contains('aspect-video')).toBe(true);
    expect(within(placeholder).getByText('ĐPS')).toBeTruthy();
    expect(within(placeholder).getByText('Chưa có ảnh')).toBeTruthy();
    expect(within(placeholder).queryByText(solution.title)).toBeNull();

    rerender(<CoverImage solution={{ ...solution, techType: 'hybrid' }} src={undefined} />);
    expect(screen.getByRole('img', { name: `Chưa có ảnh: ${solution.title}` }).classList.contains('bg-nav-active')).toBe(true);
  });

  it('dùng ảnh thật trước và bỏ lỗi cũ khi URL hoặc giải pháp thay đổi', () => {
    const { rerender } = render(<CoverImage solution={solution} src={first} />);
    const getImage = () => screen.getByRole('img', { name: solution.title });
    expect(getImage().getAttribute('src')).toBe(first);
    fireEvent.error(getImage());
    expect(screen.getByRole('img', { name: `Chưa có ảnh: ${solution.title}` })).toBeTruthy();

    rerender(<CoverImage solution={solution} src={second} />);
    expect(getImage().getAttribute('src')).toBe(second);
    fireEvent.error(getImage());

    rerender(<CoverImage solution={{ ...solution, id: 'second' }} src={second} />);
    expect(getImage().getAttribute('src')).toBe(second);
  });
});
