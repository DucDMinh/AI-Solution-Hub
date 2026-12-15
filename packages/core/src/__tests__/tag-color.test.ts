import { describe, expect, it } from 'vitest';
import { BASE_TAG_COLORS, nextUnusedTagColor } from '../tag-color';

const HEX_COLOR = /^#[0-9a-f]{6}$/;

describe('nextUnusedTagColor', () => {
  it('trả màu cơ bản đầu tiên khi chưa có màu nào được dùng', () => {
    expect(nextUnusedTagColor([])).toBe(BASE_TAG_COLORS[0]);
  });

  it('bỏ qua màu đã dùng và so không phân biệt hoa thường', () => {
    const picked = nextUnusedTagColor([BASE_TAG_COLORS[0]?.toUpperCase() ?? '']);
    expect(picked).not.toBe(BASE_TAG_COLORS[0]);
    expect(BASE_TAG_COLORS).toContain(picked);
  });

  it('cùng tập đầu vào luôn cho cùng kết quả', () => {
    const used = ['#1565c0', '#2e7d32'];
    expect(nextUnusedTagColor(used)).toBe(nextUnusedTagColor(used));
  });

  it('khi hết bảng cơ bản vẫn trả màu #rrggbb mới, không trùng bảng', () => {
    const picked = nextUnusedTagColor(BASE_TAG_COLORS);
    expect(picked).toMatch(HEX_COLOR);
    expect(BASE_TAG_COLORS).not.toContain(picked);
  });

  it('sinh 3000 màu liên tiếp, mọi màu đúng dạng và không lặp', () => {
    const used: string[] = [];
    for (let count = 0; count < 3000; count += 1) used.push(nextUnusedTagColor(used));
    expect(used.every((color) => HEX_COLOR.test(color))).toBe(true);
    expect(new Set(used).size).toBe(3000);
  });
});
