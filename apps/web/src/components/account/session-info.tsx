'use client';

import * as React from 'react';
import { ErrorCallout } from '@/components/common/error-callout';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api-client';
import { getSession, logout } from '@/lib/session';
import { useResource } from '@/lib/use-resource';

export function SessionInfo() {
  const session = useResource('session', getSession);
  if (session.status === 'loading') return <Skeleton className="h-16 w-full" />;
  if (session.status === 'error') return <ErrorCallout message="Không đọc được thông tin phiên." onRetry={session.reload} />;
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
      <dt className="text-ink-muted">Tên đăng nhập</dt>
      <dd className="min-w-0 font-medium break-words">{session.data.user?.username ?? 'Chưa đăng nhập'}</dd>
      <dt className="text-ink-muted">Vai trò</dt>
      <dd>Chủ sở hữu</dd>
      <dt className="text-ink-muted">Phiên hiện tại</dt>
      <dd>{session.data.authenticated ? 'Đang hoạt động' : 'Đã hết hạn'}</dd>
    </dl>
  );
}

export function LogoutButton() {
  const [failed, setFailed] = React.useState(false);

  async function confirm() {
    setFailed(false);
    try {
      await logout();
    } catch (error) {
      // 401 = phiên đã hết, coi như đã đăng xuất.
      if (!(error instanceof ApiError && error.status === 401)) {
        setFailed(true);
        return;
      }
    }
    window.location.assign('/login');
  }

  return (
    <Dialog>
      <DialogTrigger className="rounded-[var(--radius-md)] border border-input px-4 text-sm font-medium text-[var(--danger-ink)]">
        Đăng xuất
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Đăng xuất khỏi thiết bị này?</DialogTitle>
        <DialogDescription className="mt-2">Bạn sẽ cần đăng nhập lại để tiếp tục.</DialogDescription>
        {failed ? <p role="alert" className="mt-2 text-sm text-[var(--danger-ink)]">Chưa đăng xuất được, vui lòng thử lại.</p> : null}
        <DialogFooter className="mt-4">
          <DialogClose className="rounded-[var(--radius-md)] px-4 text-sm">Huỷ</DialogClose>
          <Button variant="destructive" onClick={confirm}>Đăng xuất</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
