// @vitest-environment jsdom
import * as React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { mockSolutions } from '@/lib/solutions-fixture';
import { AutoCover, CoverImage } from './cover-image';

afterEach(cleanup);

const solution = { id: 'first', title: 'Điều phối sự kiện và khách tham quan', techType: 'software' } as const;
const first = 'https://example.com/first.jpg';
const second = 'https://example.com/second.jpg';
const autoSrc = 'https://source.example/og.jpg';
/** Bìa thật nằm trong wrapper có `relative` như Xem nhanh/Chi tiết. */
const cover = (patch: { imageUrl?: string; autoCoverUrl?: string }) => (
  <div className="relative">
    <AutoCover solution={{ ...mockSolutions[0], imageUrl: undefined, autoCoverUrl: undefined, ...patch }} />
  </div>
);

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

describe('AutoCover (CR-069)', () => {
  const title = mockSolutions[0].title;

  it('ảnh tự lấy: gắn nhãn "Ảnh từ nguồn" chỉ sau khi tải xong, mất khi ảnh lỗi', () => {
    render(cover({ autoCoverUrl: autoSrc }));
    const image = screen.getByRole('img', { name: title });
    expect(image.getAttribute('src')).toBe(autoSrc);
    expect(screen.queryByText('Ảnh từ nguồn')).toBeNull();

    fireEvent.load(image);
    const label = screen.getByText('Ảnh từ nguồn');
    // Nằm chồng trên khung ảnh, không đẩy vỡ tỉ lệ 16:9 của ảnh.
    expect(label.className).toContain('absolute');

    fireEvent.error(screen.getByRole('img', { name: title }));
    expect(screen.getByRole('img', { name: `Chưa có ảnh: ${title}` })).toBeTruthy();
    expect(screen.queryByText('Ảnh từ nguồn')).toBeNull();
  });

  it('Sheet có ảnh thì dùng ảnh Sheet và không bao giờ gắn nhãn, dù có cả ảnh tự lấy', () => {
    render(cover({ imageUrl: first, autoCoverUrl: autoSrc }));
    const image = screen.getByRole('img', { name: title });
    expect(image.getAttribute('src')).toBe(first);
    fireEvent.load(image);
    expect(screen.queryByText('Ảnh từ nguồn')).toBeNull();
  });

  it('thiếu cả Sheet lẫn ảnh tự lấy → placeholder, không nhãn', () => {
    render(cover({}));
    expect(screen.getByRole('img', { name: `Chưa có ảnh: ${title}` })).toBeTruthy();
    expect(screen.queryByText('Ảnh từ nguồn')).toBeNull();
  });
});
