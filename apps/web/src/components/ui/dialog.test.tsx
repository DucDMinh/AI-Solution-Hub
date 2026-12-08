import * as React from 'react';
import { afterEach, describe, expect, it, beforeAll, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from './dialog';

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

describe('Dialog — keyboard / focus / a11y', () => {
  it('mở dialog: focus chuyển vào title (aria-labelledby)', () => {
    render(
      <Dialog>
        <DialogTrigger>Mở</DialogTrigger>
        <DialogContent>
          <DialogTitle>Tiêu đề đối thoại</DialogTitle>
          <DialogClose>Đóng</DialogClose>
        </DialogContent>
      </Dialog>,
    );

    fireEvent.click(screen.getByText('Mở'));

    const dialog = screen.getByRole('dialog') as HTMLDialogElement;
    expect(dialog.open).toBe(true);

    const title = screen.getByText('Tiêu đề đối thoại');
    expect(document.activeElement).toBe(title);
    expect(dialog.getAttribute('aria-labelledby')).toBe(title.id);
  });

  it('mở dialog: overlay/scrim render chắn nền', () => {
    render(
      <Dialog>
        <DialogTrigger>Mở</DialogTrigger>
        <DialogContent>
          <DialogTitle>Tiêu đề</DialogTitle>
        </DialogContent>
      </Dialog>,
    );

    fireEvent.click(screen.getByText('Mở'));

    const dialog = screen.getByRole('dialog') as HTMLDialogElement;
    expect(dialog).toBeTruthy();
    expect(dialog.className).toContain('inset-0');
  });

  it('Esc đóng dialog + gọi onOpenChange(false)', () => {
    const onOpenChange = vi.fn();
    render(
      <Dialog onOpenChange={onOpenChange}>
        <DialogTrigger>Mở</DialogTrigger>
        <DialogContent>
          <DialogTitle>Tiêu đề</DialogTitle>
          <DialogClose>Đóng</DialogClose>
        </DialogContent>
      </Dialog>,
    );

    fireEvent.click(screen.getByText('Mở'));
    expect((screen.getByRole('dialog') as HTMLDialogElement).open).toBe(true);

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('focus trap: Tab cycles trong dialog (first ↔ last)', () => {
    render(
      <Dialog>
        <DialogTrigger>Mở</DialogTrigger>
        <DialogContent>
          <DialogTitle tabIndex={-1}>Tiêu đề</DialogTitle>
          <button>Nút 1</button>
          <button>Nút 2</button>
          <DialogClose>Đóng</DialogClose>
        </DialogContent>
      </Dialog>,
    );

    fireEvent.click(screen.getByText('Mở'));

    const dialog = screen.getByRole('dialog');
    const buttons = dialog.querySelectorAll('button');
    const firstBtn = buttons[0];
    const lastBtn = buttons[buttons.length - 1];

    // Tab từ nút cuối → vòng về nút đầu tiên (trap)
    lastBtn.focus();
    fireEvent.keyDown(lastBtn, { key: 'Tab' });
    expect(document.activeElement).toBe(firstBtn);

    // Shift+Tab từ nút đầu → vòng về nút cuối (trap)
    firstBtn.focus();
    fireEvent.keyDown(firstBtn, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(lastBtn);
  });

  it('đóng dialog: focus quay lại trigger', () => {
    const { container } = render(
      <Dialog>
        <DialogTrigger>Mở</DialogTrigger>
        <DialogContent>
          <DialogTitle>Tiêu đề</DialogTitle>
          <DialogClose>Đóng</DialogClose>
        </DialogContent>
      </Dialog>,
    );

    const trigger = screen.getByText('Mở');
    fireEvent.click(trigger);
    expect(document.activeElement).not.toBe(trigger);

    const closeBtn = screen.getByText('Đóng');
    fireEvent.click(closeBtn);

    expect(document.activeElement).toBe(trigger);
    // Dialog đã đóng → không còn trong accessibility tree; kiểm tra qua DOM.
    expect((container.querySelector('dialog') as HTMLDialogElement).open).toBe(false);
  });

  it('DialogTrigger hit area tối thiểu 44×44px', () => {
    render(
      <Dialog>
        <DialogTrigger>Mở</DialogTrigger>
        <DialogContent>
          <DialogTitle>Tiêu đề</DialogTitle>
        </DialogContent>
      </Dialog>,
    );

    const trigger = screen.getByText('Mở');
    expect(trigger.className).toContain('min-h-[44px]');
    expect(trigger.className).toContain('min-w-[44px]');
  });

  it('DialogClose hit area tối thiểu 44×44px', () => {
    render(
      <Dialog>
        <DialogTrigger>Mở</DialogTrigger>
        <DialogContent>
          <DialogTitle>Tiêu đề</DialogTitle>
          <DialogClose>Đóng</DialogClose>
        </DialogContent>
      </Dialog>,
    );

    fireEvent.click(screen.getByText('Mở'));
    const closeBtn = screen.getByText('Đóng');
    expect(closeBtn.className).toContain('min-h-[44px]');
    expect(closeBtn.className).toContain('min-w-[44px]');
  });

  it('DialogDescription có aria-describedby trên dialog', () => {
    render(
      <Dialog>
        <DialogTrigger>Mở</DialogTrigger>
        <DialogContent>
          <DialogTitle>Tiêu đề</DialogTitle>
          <DialogDescription>Mô tả bổ sung</DialogDescription>
        </DialogContent>
      </Dialog>,
    );

    fireEvent.click(screen.getByText('Mở'));

    const dialog = screen.getByRole('dialog') as HTMLDialogElement;
    const description = screen.getByText('Mô tả bổ sung');
    expect(dialog.getAttribute('aria-describedby')).toBe(description.id);
  });

  it('không có DialogDescription → dialog không gắn aria-describedby trỏ tới id không tồn tại', () => {
    render(
      <Dialog>
        <DialogTrigger>Mở</DialogTrigger>
        <DialogContent>
          <DialogTitle>Tiêu đề</DialogTitle>
        </DialogContent>
      </Dialog>,
    );

    fireEvent.click(screen.getByText('Mở'));
    const dialog = screen.getByRole('dialog') as HTMLDialogElement;
    expect(dialog.getAttribute('aria-describedby')).toBeNull();
  });

  it('consumer onClick trên DialogTrigger được gọi và dialog vẫn mở', () => {
    const onTriggerClick = vi.fn();
    render(
      <Dialog>
        <DialogTrigger onClick={onTriggerClick}>Mở</DialogTrigger>
        <DialogContent>
          <DialogTitle>Tiêu đề</DialogTitle>
        </DialogContent>
      </Dialog>,
    );

    fireEvent.click(screen.getByText('Mở'));
    expect(onTriggerClick).toHaveBeenCalledTimes(1);
    expect((screen.getByRole('dialog') as HTMLDialogElement).open).toBe(true);
  });

  it('consumer onClick preventDefault trên DialogTrigger → dialog không mở', () => {
    const onOpenChange = vi.fn();
    render(
      <Dialog onOpenChange={onOpenChange}>
        <DialogTrigger onClick={(e) => e.preventDefault()}>Mở</DialogTrigger>
        <DialogContent>
          <DialogTitle>Tiêu đề</DialogTitle>
        </DialogContent>
      </Dialog>,
    );

    fireEvent.click(screen.getByText('Mở'));
    expect(onOpenChange).not.toHaveBeenCalledWith(true);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('consumer onClick preventDefault trên DialogClose → dialog vẫn mở', () => {
    render(
      <Dialog>
        <DialogTrigger>Mở</DialogTrigger>
        <DialogContent>
          <DialogTitle>Tiêu đề</DialogTitle>
          <DialogClose onClick={(e) => e.preventDefault()}>Đóng</DialogClose>
        </DialogContent>
      </Dialog>,
    );

    fireEvent.click(screen.getByText('Mở'));
    fireEvent.click(screen.getByText('Đóng'));
    expect((screen.getByRole('dialog') as HTMLDialogElement).open).toBe(true);
  });

  it('native cancel (Esc ở tầng browser) bị preventDefault để controlled không desync', () => {
    const onOpenChange = vi.fn();
    render(
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogTitle>Tiêu đề</DialogTitle>
        </DialogContent>
      </Dialog>,
    );

    const dialog = screen.getByRole('dialog') as HTMLDialogElement;
    const notPrevented = fireEvent(dialog, new Event('cancel', { cancelable: true }));
    expect(notPrevented).toBe(false);
    expect(dialog.open).toBe(true);
  });

  it('consumer onClick trên DialogClose được gọi và dialog vẫn đóng', () => {
    const onCloseClick = vi.fn();
    render(
      <Dialog>
        <DialogTrigger>Mở</DialogTrigger>
        <DialogContent>
          <DialogTitle>Tiêu đề</DialogTitle>
          <DialogClose onClick={onCloseClick}>Đóng</DialogClose>
        </DialogContent>
      </Dialog>,
    );

    fireEvent.click(screen.getByText('Mở'));
    expect((screen.getByRole('dialog') as HTMLDialogElement).open).toBe(true);

    fireEvent.click(screen.getByText('Đóng'));
    expect(onCloseClick).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
