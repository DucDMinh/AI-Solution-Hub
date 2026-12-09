import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { refreshResources, useResource } from './use-resource';

afterEach(cleanup);

/** Mỗi lần gọi `load` tạo một promise điều khiển tay, để test đúng thứ tự trả về. */
function deferredLoader() {
  const calls: Array<{ resolve: (value: string) => void; reject: (error: Error) => void }> = [];
  const load = () => new Promise<string>((resolve, reject) => calls.push({ resolve, reject }));
  const settle = async (index: number, value: string | Error) => {
    await act(async () => {
      if (value instanceof Error) calls[index]!.reject(value);
      else calls[index]!.resolve(value);
    });
  };
  return { calls, load, settle };
}

function setup() {
  const loader = deferredLoader();
  const statuses: string[] = [];
  const hook = renderHook(
    ({ id }: { id: string }) => {
      const resource = useResource(id, loader.load);
      statuses.push(resource.status);
      return resource;
    },
    { initialProps: { id: 'a' } },
  );
  const data = () => (hook.result.current.status === 'ready' ? hook.result.current.data : undefined);
  return { ...loader, ...hook, statuses, data };
}

describe('useResource: làm mới nền', () => {
  it('giữ dữ liệu cũ trong lúc tải, không quay về loading, rồi thay dữ liệu mới', async () => {
    const t = setup();
    await t.settle(0, 'cũ');
    t.statuses.length = 0;

    act(() => refreshResources());
    expect(t.calls).toHaveLength(2);
    expect(t.data()).toBe('cũ');

    await t.settle(1, 'mới');
    expect(t.data()).toBe('mới');
    expect(t.statuses).not.toContain('loading');
  });

  it('tải nền lỗi thì giữ dữ liệu cũ', async () => {
    const t = setup();
    await t.settle(0, 'cũ');
    act(() => refreshResources());
    await t.settle(1, new Error('mạng'));
    expect(t.result.current.status).toBe('ready');
    expect(t.data()).toBe('cũ');
  });

  it('refresh() chỉ tải lại resource của chính nó', async () => {
    const t = setup();
    await t.settle(0, 'cũ');
    act(() => t.result.current.refresh());
    await t.settle(1, 'mới');
    expect(t.data()).toBe('mới');
  });

  it('phản hồi cũ về muộn không đè phản hồi mới hơn', async () => {
    const t = setup();
    act(() => refreshResources());
    await t.settle(1, 'mới');
    await t.settle(0, 'cũ');
    expect(t.data()).toBe('mới');
  });

  it('tải nền lỗi khi lần đầu chưa xong: vẫn nhận kết quả lần đầu', async () => {
    const t = setup();
    act(() => refreshResources());
    await t.settle(1, new Error('mạng'));
    expect(t.result.current.status).toBe('loading');
    await t.settle(0, 'đầu');
    expect(t.data()).toBe('đầu');
  });

  it('đổi key vẫn qua loading, bỏ phản hồi nền của key cũ', async () => {
    const t = setup();
    await t.settle(0, 'a');
    act(() => refreshResources());
    t.rerender({ id: 'b' });
    expect(t.result.current.status).toBe('loading');
    await t.settle(1, 'a-muộn');
    expect(t.result.current.status).toBe('loading');
    await t.settle(2, 'b');
    expect(t.data()).toBe('b');
  });

  it('reload() vẫn qua loading', async () => {
    const t = setup();
    await t.settle(0, 'cũ');
    act(() => t.result.current.reload());
    expect(t.result.current.status).toBe('loading');
    await t.settle(1, 'mới');
    await waitFor(() => expect(t.data()).toBe('mới'));
  });

  it('unmount thì thôi nghe sự kiện', async () => {
    const t = setup();
    await t.settle(0, 'cũ');
    t.unmount();
    refreshResources();
    expect(t.calls).toHaveLength(1);
  });
});
