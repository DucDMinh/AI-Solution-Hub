import * as React from 'react';
import { afterEach, describe, expect, it, beforeAll, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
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

describe('Dialog — consumer handlers / cancel', () => {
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
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    // Parent giữ open=true → dialog vẫn mở (native close bị chặn, không desync/reopen).
    expect(dialog.open).toBe(true);
  });

  it('controlled keydown Escape + cancel: parent giữ open=true → onOpenChange(false) đúng 1 lần, dialog vẫn open', () => {
    const onOpenChange = vi.fn();
    render(
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogTitle>Tiêu đề</DialogTitle>
        </DialogContent>
      </Dialog>,
    );

    const dialog = screen.getByRole('dialog') as HTMLDialogElement;
    fireEvent.keyDown(dialog, { key: 'Escape' });
    fireEvent(dialog, new Event('cancel', { cancelable: true }));

    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(dialog.open).toBe(true);
  });

  it('cancel-only (không keydown) ở uncontrolled đóng dialog + gọi onOpenChange(false)', () => {
    const onOpenChange = vi.fn();
    const onCancel = vi.fn();
    render(
      <Dialog onOpenChange={onOpenChange}>
        <DialogTrigger>Mở</DialogTrigger>
        <DialogContent onCancel={onCancel}>
          <DialogTitle>Tiêu đề</DialogTitle>
          <DialogClose>Đóng</DialogClose>
        </DialogContent>
      </Dialog>,
    );

    fireEvent.click(screen.getByText('Mở'));
    const dialog = screen.getByRole('dialog') as HTMLDialogElement;
    expect(dialog.open).toBe(true);

    onOpenChange.mockClear();
    fireEvent(dialog, new Event('cancel', { cancelable: true }));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(dialog.open).toBe(false);
  });

  it('consumer onCancel preventDefault → veto đóng, dialog vẫn mở', () => {
    const onCancel = vi.fn((e: React.SyntheticEvent<HTMLDialogElement>) => e.preventDefault());
    render(
      <Dialog>
        <DialogTrigger>Mở</DialogTrigger>
        <DialogContent onCancel={onCancel}>
          <DialogTitle>Tiêu đề</DialogTitle>
          <DialogClose>Đóng</DialogClose>
        </DialogContent>
      </Dialog>,
    );

    fireEvent.click(screen.getByText('Mở'));
    const dialog = screen.getByRole('dialog') as HTMLDialogElement;
    expect(dialog.open).toBe(true);

    fireEvent(dialog, new Event('cancel', { cancelable: true }));

    expect(onCancel).toHaveBeenCalledTimes(1);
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
