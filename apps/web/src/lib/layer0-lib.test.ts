import { describe, expect, it } from 'vitest';
import { libraryQueryString, parseLibraryQuery } from './library-query';
import { parseSources, safeHttpUrl, videoEmbed } from './solution-view';

describe('solution-view', () => {
  it.each([
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'youtube'],
    ['https://youtu.be/dQw4w9WgXcQ', 'youtube'],
    ['https://example.com/a.mp4', 'file'],
    ['https://evil.example/watch?v=dQw4w9WgXcQ', 'link'],
  ])('nhúng video %s → %s', (url, kind) => expect(videoEmbed(url).kind).toBe(kind));

  it('chặn URL không phải http(s)', () => {
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(safeHttpUrl('data:text/html,x')).toBeNull();
    expect(safeHttpUrl('https://example.com/a')).toBe('https://example.com/a');
  });

  it('tách nguồn dạng tên::url', () => {
    expect(parseSources('A::https://example.com/a || B::javascript:alert(1)')).toEqual([
      { name: 'A', url: 'https://example.com/a' },
      { name: 'B', url: null },
    ]);
  });
});

describe('library-query', () => {
  it('mặc định ra chuỗi rỗng, giá trị lạ về newest', () => {
    expect(libraryQueryString(parseLibraryQuery({ sort: 'bogus' }))).toBe('');
  });

  it('giữ search + sort', () => {
    expect(libraryQueryString({ search: ' bàn ', sort: 'oldest' })).toBe('?search=b%C3%A0n&sort=oldest');
  });
});
