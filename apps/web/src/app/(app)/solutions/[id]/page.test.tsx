import * as React from 'react';
import { describe, expect, it } from 'vitest';
import DetailPage from './page';

type DetailElement = React.ReactElement<{ id: string; query: string }>;

/** Query mà trang Chi tiết truyền xuống màn hình: đây là ngữ cảnh Bài trước/Bài tiếp và nút quay lại. */
async function detailQueryFor(search: Record<string, string | string[] | undefined>) {
  const element = await DetailPage({
    params: Promise.resolve({ id: 's1' }),
    searchParams: Promise.resolve(search),
  }) as DetailElement;
  return element.props.query;
}

describe('trang Chi tiết chuẩn hoá query theo tab (CR-050)', () => {
  it.each([
    [{ status: 'new', sort: 'oldest', page: '3' }, '?sort=oldest&status=new'],
    [{ status: 'archive' }, '?status=archive'],
    [{ status: 'new,archive' }, ''],
    [{ status: 'bogus,archive' }, ''],
    [{ status: 'new', read: '1' }, '?read=1'],
    [{ liked: '1', status: 'archive' }, '?liked=1'],
    [{}, ''],
  ])('URL %j → query của Chi tiết %j', async (search, expected) => {
    expect(await detailQueryFor(search)).toBe(expected);
  });

  it('id trong đường dẫn được giải mã và truyền xuống màn hình', async () => {
    const element = await DetailPage({
      params: Promise.resolve({ id: 'a%20b' }),
      searchParams: Promise.resolve({}),
    }) as DetailElement;
    expect(element.props.id).toBe('a b');
  });
});
