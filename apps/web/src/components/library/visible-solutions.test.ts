import { describe, expect, it } from 'vitest';
import type { SolutionDTO } from '@aih/contracts';
import { parseLibraryQuery } from '@/lib/library-query';
import { mockSolutions } from '@/lib/solutions-fixture';
import { keepsInLibraryView } from './visible-solutions';

const bai = (patch: Partial<SolutionDTO>): SolutionDTO => ({
  ...mockSolutions[0], isRead: false, isLiked: false, isShortlisted: false, feasibility: 'pending', ...patch,
});
const unread = bai({});
const read = bai({ isRead: true });
const liked = bai({ isLiked: true });
const shortlisted = bai({ isShortlisted: true, feasibility: 'feasible' });
const likedShortlisted = bai({ isLiked: true, isShortlisted: true, feasibility: 'feasible' });
const readLiked = bai({ isRead: true, isLiked: true });

describe('keepsInLibraryView', () => {
  it.each([
    ['trang chủ ẩn bài đã đọc, giữ bài chưa đọc', '', unread, true],
    ['trang chủ ẩn bài đã đọc', '', read, false],
    ['Đã đọc ẩn bài chưa đọc', 'read=1', unread, false],
    ['Đã đọc giữ bài đã đọc', 'read=1', read, true],
    ['Đã thích bỏ bài chưa thích, không xét phạm vi đọc', 'liked=1', unread, false],
    ['Đã thích giữ bài đã thích dù đã đọc', 'liked=1', readLiked, true],
    ['Danh sách rút gọn bỏ bài không rút gọn', 'shortlisted=1', unread, false],
    ['Danh sách rút gọn không ẩn bài đã đọc', 'shortlisted=1', bai({ isShortlisted: true, isRead: true, feasibility: 'feasible' }), true],
    ['Danh sách rút gọn giữ bài rút gọn', 'shortlisted=1', shortlisted, true],
    ['Khả thi chỉ giữ giá trị đã chọn', 'feasibility=pending', unread, true],
    ['Khả thi bỏ bài feasible khi chọn pending', 'feasibility=pending', shortlisted, false],
    ['Khả thi nhiều giá trị giữ bài khớp một trong số đó', 'feasibility=pending,feasible', shortlisted, true],
    ['Khả thi nhiều giá trị bỏ bài không khớp', 'feasibility=pending,feasible', bai({ feasibility: 'not_feasible' }), false],
    ['liked và shortlisted cùng bật: cần cả hai', 'liked=1&shortlisted=1', liked, false],
    ['liked và shortlisted cùng bật: đủ cả hai thì giữ', 'liked=1&shortlisted=1', likedShortlisted, true],
    ['read và liked cùng bật: cần cả hai', 'read=1&liked=1', liked, false],
    ['read và liked cùng bật: đủ cả hai thì giữ', 'read=1&liked=1', readLiked, true],
    ['Khả thi kết hợp Đã thích', 'liked=1&feasibility=feasible', likedShortlisted, true],
  ])('%s', (_label, search, item, expected) => {
    const params = Object.fromEntries(new URLSearchParams(search));
    expect(keepsInLibraryView(item, parseLibraryQuery(params))).toBe(expected);
  });
});
