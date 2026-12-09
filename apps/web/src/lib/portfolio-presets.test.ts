import { describe, expect, it } from 'vitest';
import type { SolutionDTO } from '@aih/contracts';
import { mockSolutions } from '@/lib/solutions-fixture';
import { idsForPreset, moveSelected, sameSelection, toggleSelected, visibleSelection } from './portfolio-presets';

const make = (id: string, domain: string, scaleTier?: SolutionDTO['scaleTier']): SolutionDTO => ({
  ...mockSolutions[0]!,
  id,
  domain,
  scaleTier,
});

const eligible = [
  make('t1', 'tourism', 'small'),
  make('f1', 'fnb', 'medium'),
  make('h1', 'heritage', 'large'),
  make('t2', 'tourism'),
  make('x1', 'logistics', 'small'),
];

describe('idsForPreset', () => {
  it.each([
    ['all', ['t1', 'f1', 'h1', 't2', 'x1']],
    ['tourism', ['t1', 't2']],
    ['fnb', ['f1']],
    ['heritage', ['h1']],
    ['small', ['t1', 'x1']],
    ['medium', ['f1']],
    ['large', ['h1']],
  ] as const)('%s chọn đúng tập theo thứ tự eligible', (filter, expected) => {
    expect(idsForPreset(eligible, filter)).toEqual(expected);
  });

  it('trả rỗng khi không bài nào khớp', () => {
    expect(idsForPreset([make('x1', 'logistics')], 'fnb')).toEqual([]);
    expect(idsForPreset([make('x1', 'logistics')], 'large')).toEqual([]);
  });
});

describe('visibleSelection', () => {
  it('giữ thứ tự đã chọn, bỏ id không còn đủ điều kiện và id trùng', () => {
    expect(visibleSelection(['h1', 'gone', 't1', 'h1'], eligible)).toEqual(['h1', 't1']);
  });
});

describe('sameSelection', () => {
  it('so theo tập, không xét thứ tự', () => {
    expect(sameSelection(['b', 'a'], ['a', 'b'])).toBe(true);
    expect(sameSelection([], [])).toBe(true);
    expect(sameSelection(['a'], ['a', 'b'])).toBe(false);
    expect(sameSelection(['a', 'c'], ['a', 'b'])).toBe(false);
    expect(sameSelection(['a', 'b', 'c'], ['a', 'b'])).toBe(false);
  });
});

describe('toggleSelected', () => {
  it('thêm vào cuối hoặc bỏ ra, không sửa mảng gốc', () => {
    const ids = ['h1', 't1'];
    expect(toggleSelected(ids, 'f1')).toEqual(['h1', 't1', 'f1']);
    expect(toggleSelected(ids, 'h1')).toEqual(['t1']);
    expect(ids).toEqual(['h1', 't1']);
  });
});

describe('moveSelected', () => {
  const ids = ['a', 'b', 'c'];

  it('đổi chỗ với phần tử liền kề', () => {
    expect(moveSelected(ids, 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(moveSelected(ids, 'b', 1)).toEqual(['a', 'c', 'b']);
    expect(ids).toEqual(['a', 'b', 'c']);
  });

  it('giữ nguyên ở hai đầu và khi id không có trong danh sách', () => {
    expect(moveSelected(ids, 'a', -1)).toEqual(ids);
    expect(moveSelected(ids, 'c', 1)).toEqual(ids);
    expect(moveSelected(ids, 'z', -1)).toEqual(ids);
  });
});
