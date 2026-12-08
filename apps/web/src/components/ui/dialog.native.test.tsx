import * as React from 'react';
import { afterEach, describe, expect, it, beforeAll, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { Dialog, DialogTrigger, DialogContent, DialogTitle, DialogClose } from './dialog';

// jsdom không triển khai HTMLDialogElement.showModal() / close().
// Mock bằng attribute `open`: testing-library chỉ thấy dialog ở trạng thái
// open trong accessibility tree khi attribute hiện diện (getter giả không đủ).
beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    value: function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    },
    writable: true,
    configurable: true,
  });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', {
    value: function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    },
    writable: true,
    configurable: true,
  });
});

afterEach(() => cleanup());

describe('Dialog — native <dialog> / focus', () => {
  // Class `flex` trần đè `dialog:not([open]) { display: none }` của browser → dialog đóng vẫn hiện.
  it('dialog đóng bị ẩn, chỉ hiện khi [open]; không giữ box mặc định của browser', () => {
    render(
      <Dialog>
        <DialogContent>
          <DialogTitle>Tiêu đề</DialogTitle>
        </DialogContent>
      </Dialog>,
    );
    const classes = (document.querySelector('dialog') as HTMLDialogElement).className.split(' ');
    expect(classes).toEqual(expect.arrayContaining(['hidden', 'open:flex', 'bg-transparent', 'max-w-none', 'max-h-none']));
    expect(classes).not.toContain('flex');
  });

  const focusDialog = (open?: boolean) => (
    <>
      <button>Bên ngoài</button>
      <Dialog open={open}>
        <DialogTrigger>Mở</DialogTrigger>
        <DialogContent>
          <DialogTitle>Tiêu đề</DialogTitle>
          <DialogClose>Đóng</DialogClose>
        </DialogContent>
      </Dialog>
    </>
  );

  it.each([undefined, false])('mount đóng (open=%s) không cướp focus', (open) => {
    const { rerender } = render(<><button>Bên ngoài</button></>);
    screen.getByText('Bên ngoài').focus();
    rerender(focusDialog(open));
    expect(document.activeElement).toBe(screen.getByText('Bên ngoài'));
  });

  it('controlled open true → false trả focus về trigger', () => {
    const { rerender } = render(focusDialog(true));
    rerender(focusDialog(false));
    expect(document.activeElement).toBe(screen.getByText('Mở'));
  });

  it('closed → open → closed focus trigger đúng 1 lần', () => {
    render(focusDialog());
    const trigger = screen.getByText('Mở');
    const focus = vi.spyOn(trigger, 'focus');
    fireEvent.click(trigger);
    expect(focus).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Đóng'));
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it('consumer veto onCancel → không trả focus về trigger', () => {
    render(
      <Dialog>
        <DialogTrigger>Mở</DialogTrigger>
        <DialogContent onCancel={(e) => e.preventDefault()}>
          <DialogTitle>Tiêu đề</DialogTitle>
        </DialogContent>
      </Dialog>,
    );
    const trigger = screen.getByText('Mở');
    fireEvent.click(trigger);
    const focus = vi.spyOn(trigger, 'focus');
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    expect(focus).not.toHaveBeenCalled();
  });

  // jsdom cho focus cả phần tử trong dialog đóng → phải assert thứ tự gọi:
  // browser thật chỉ focus được title SAU showModal(), và trigger SAU close() (trước đó còn inert).
  it('thứ tự: focus title sau showModal(), focus trigger sau close()', () => {
    render(focusDialog());
    const trigger = screen.getByText('Mở');
    const dialog = document.querySelector('dialog') as HTMLDialogElement;
    const openAtFocus: Record<'title' | 'trigger', boolean[]> = { title: [], trigger: [] };
    vi.spyOn(screen.getByText('Tiêu đề'), 'focus').mockImplementation(() => {
      openAtFocus.title.push(dialog.open);
    });
    vi.spyOn(trigger, 'focus').mockImplementation(() => {
      openAtFocus.trigger.push(dialog.open);
    });
    fireEvent.click(trigger);
    fireEvent.click(screen.getByText('Đóng'));
    expect(openAtFocus).toEqual({ title: [true], trigger: [false] });
  });

  /** Browser tự đóng dialog (Esc lần 2 trong Chrome, hoặc form method=dialog): chỉ có event `close`. */
  const nativeClose = (dialog: HTMLDialogElement) =>
    act(() => {
      dialog.removeAttribute('open');
      dialog.dispatchEvent(new Event('close'));
    });
  const theDialog = () => document.querySelector('dialog') as HTMLDialogElement;

  it('native close sau khi consumer veto → mở lại, state không lệch', () => {
    const onOpenChange = vi.fn();
    render(
      <Dialog onOpenChange={onOpenChange}>
        <DialogTrigger>Mở</DialogTrigger>
        <DialogContent onCancel={(e) => e.preventDefault()}>
          <DialogTitle>Tiêu đề</DialogTitle>
        </DialogContent>
      </Dialog>,
    );
    fireEvent.click(screen.getByText('Mở'));
    fireEvent(theDialog(), new Event('cancel', { cancelable: true }));
    onOpenChange.mockClear();
    nativeClose(theDialog());
    expect(theDialog().open).toBe(true);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('native close khi controlled parent giữ open=true → báo onOpenChange(false) và mở lại', () => {
    const onOpenChange = vi.fn();
    render(
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogTitle>Tiêu đề</DialogTitle>
        </DialogContent>
      </Dialog>,
    );
    nativeClose(theDialog());
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(theDialog().open).toBe(true);
  });

  it('form method=dialog đóng → state đồng bộ, trigger mở lại được (kể cả sau một lần veto)', () => {
    render(
      <Dialog>
        <DialogTrigger>Mở</DialogTrigger>
        <DialogContent onCancel={(e) => e.preventDefault()}>
          <DialogTitle>Tiêu đề</DialogTitle>
          <form method="dialog">
            <button>Xong</button>
          </form>
        </DialogContent>
      </Dialog>,
    );
    fireEvent.click(screen.getByText('Mở'));
    fireEvent(theDialog(), new Event('cancel', { cancelable: true }));
    fireEvent.submit(document.querySelector('form') as HTMLFormElement);
    nativeClose(theDialog());
    expect(theDialog().open).toBe(false);
    fireEvent.click(screen.getByText('Mở'));
    expect(theDialog().open).toBe(true);
  });

  it('`cancel` nổi lên từ phần tử con (input file) không đóng dialog', () => {
    const onOpenChange = vi.fn();
    const onCancel = vi.fn();
    render(
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent onCancel={onCancel}>
          <DialogTitle>Tiêu đề</DialogTitle>
          <input type="file" aria-label="Tệp" />
        </DialogContent>
      </Dialog>,
    );
    fireEvent(screen.getByLabelText('Tệp'), new Event('cancel', { bubbles: true, cancelable: true }));
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('Shift+Tab ngay sau khi mở (focus ở title) vòng về phần tử cuối', () => {
    render(focusDialog(true));
    const title = screen.getByText('Tiêu đề');
    expect(document.activeElement).toBe(title);
    expect(fireEvent.keyDown(title, { key: 'Tab', shiftKey: true })).toBe(false);
    expect(document.activeElement).toBe(screen.getByText('Đóng'));
  });

  it('dialog không có phần tử focus được: Tab không thoát ra ngoài', () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Tiêu đề</DialogTitle>
        </DialogContent>
      </Dialog>,
    );
    expect(fireEvent.keyDown(screen.getByText('Tiêu đề'), { key: 'Tab' })).toBe(false);
  });
});
