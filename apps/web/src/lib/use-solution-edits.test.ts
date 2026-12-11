import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { mockSolutions } from './solutions-fixture';
import { useSolutionEdits } from './use-solution-edits';

const patch = vi.hoisted(() => vi.fn());
vi.mock('./api-client', () => ({ api: { patch } }));

describe('useSolutionEdits.withEdits với trang cache cũ', () => {
  it('trang tải trước khi lưu vẫn bị đè bởi giá trị đã lưu mới hơn, dữ liệu tải sau lần lưu thì giữ nguyên', async () => {
    const unread = { ...mockSolutions[0], isRead: false };
    patch.mockResolvedValue({ ...unread, isRead: true });
    const { result } = renderHook(() => useSolutionEdits());

    // Trang cache được tải khi order còn 0; lần lưu sau đó có order lớn hơn.
    const cachedPageFetchedBefore = result.current.order.current;
    await act(async () => {
      await result.current.saveEvaluation(unread.id, { is_read: true });
    });

    expect(result.current.withEdits(unread, cachedPageFetchedBefore).isRead).toBe(true);
    expect(result.current.withEdits(unread, result.current.order.current).isRead).toBe(false);
  });
});
