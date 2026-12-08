import * as React from 'react';
import { ChangePasswordForm } from '@/components/account/change-password-form';
import { LogoutButton, SessionInfo } from '@/components/account/session-info';
import { PageHead } from '@/components/common/page-head';
import { Card } from '@/components/ui/card';

export default function AccountPage() {
  return (
    <>
      <PageHead title="Tài khoản" />
      <div className="flex max-w-2xl flex-col gap-4">
        <Card className="p-5">
          <h2 className="mb-3 text-xl font-bold">Thông tin đăng nhập</h2>
          <SessionInfo />
        </Card>
        <Card className="p-5">
          <h2 className="mb-3 text-xl font-bold">Đổi mật khẩu</h2>
          <ChangePasswordForm />
        </Card>
        <Card className="p-5">
          <h2 className="mb-3 text-xl font-bold">Đăng xuất khỏi thiết bị này</h2>
          <LogoutButton />
        </Card>
      </div>
    </>
  );
}
