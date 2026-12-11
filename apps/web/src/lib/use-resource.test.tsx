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

function setup(options: { swr?: boolean } = {}, id = 'a') {
  const loader = deferredLoader();
  const statuses: string[] = [];
  const hook = renderHook(
    ({ id: currentId }: { id: string }) => {
      const resource = useResource(currentId, loader.load, options);
      statuses.push(resource.status);
      return resource;
    },
    { initialProps: { id } },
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

describe('useResource: cache stale-while-revalidate (swr)', () => {
  it('key đã xem hiện ngay dữ liệu cũ, tải nền đúng một lần rồi thay dữ liệu mới', async () => {
    const first = setup({ swr: true });
    await first.settle(0, 'cũ');
    first.unmount();

    const t = setup({ swr: true });
    expect(t.result.current.status).toBe('ready');
    expect(t.data()).toBe('cũ');
    expect(t.statuses).not.toContain('loading');
    expect(t.calls).toHaveLength(1);

    await t.settle(0, 'mới');
    expect(t.data()).toBe('mới');
    expect(t.calls).toHaveLength(1);
  });

  it('tải nền lỗi thì giữ dữ liệu cache', async () => {
    const first = setup({ swr: true });
    await first.settle(0, 'cũ');
    first.unmount();

    const t = setup({ swr: true });
    await t.settle(0, new Error('mạng'));
    expect(t.result.current.status).toBe('ready');
    expect(t.data()).toBe('cũ');
  });

  it('reload() bỏ qua cache và đi qua loading', async () => {
    const first = setup({ swr: true });
    await first.settle(0, 'cũ');
    first.unmount();

    const t = setup({ swr: true });
    act(() => t.result.current.reload());
    expect(t.result.current.status).toBe('loading');
    await t.settle(1, 'mới');
    expect(t.data()).toBe('mới');
  });

  it('không bao giờ hiện dữ liệu của key khác', async () => {
    const first = setup({ swr: true }, 'a');
    await first.settle(0, 'của a');
    first.unmount();

    const t = setup({ swr: true }, 'b');
    expect(t.result.current.status).toBe('loading');
    await t.settle(0, 'của b');
    expect(t.data()).toBe('của b');
  });

  it('chỉ giữ tối đa 50 entry, entry cũ nhất bị bỏ', async () => {
    for (let index = 0; index < 51; index += 1) {
      const t = setup({ swr: true }, `k${index}`);
      await t.settle(0, `v${index}`);
      t.unmount();
    }
    expect(setup({ swr: true }, 'k0').result.current.status).toBe('loading');
    expect(setup({ swr: true }, 'k50').result.current.status).toBe('ready');
  });

  it('không bật swr thì không đọc cache', async () => {
    const first = setup({ swr: true });
    await first.settle(0, 'cũ');
    first.unmount();

    const t = setup();
    expect(t.result.current.status).toBe('loading');
  });

  it('tải nền lỗi thì báo refreshFailed; lượt nền mới thì về false, thành công thì giữ dữ liệu mới', async () => {
    const first = setup({ swr: true });
    await first.settle(0, 'cũ');
    first.unmount();

    const t = setup({ swr: true });
    await t.settle(0, new Error('mạng'));
    expect(t.result.current.refreshFailed).toBe(true);
    expect(t.data()).toBe('cũ');

    act(() => t.result.current.refresh());
    expect(t.result.current.refreshFailed).toBe(false);
    await t.settle(1, 'mới');
    expect(t.data()).toBe('mới');
    expect(t.result.current.refreshFailed).toBe(false);
  });

  it('dữ liệu cache là stale cho tới khi lượt tải của key đó thành công', async () => {
    const first = setup({ swr: true });
    await first.settle(0, 'cũ');
    first.unmount();

    const t = setup({ swr: true });
    expect(t.result.current.stale).toBe(true);
    await t.settle(0, 'mới');
    expect(t.result.current.stale).toBe(false);
  });
});
