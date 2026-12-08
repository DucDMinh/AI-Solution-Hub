import * as React from 'react';
import { Columns2, Folder, RefreshCw, Sparkles } from 'lucide-react';
import { LoginForm } from '@/components/auth/login-form';
import { safeNext } from '@/lib/safe-next';

const BENEFITS = [
  { icon: RefreshCw, text: 'Dữ liệu giải pháp tập trung một nơi' },
  { icon: Columns2, text: 'So sánh và đánh giá khả thi' },
  { icon: Folder, text: 'Xuất Portfolio khi cần trình bày' },
];

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const notice = params.changed
    ? 'Đã đổi mật khẩu. Vui lòng đăng nhập lại.'
    : params.expired
      ? 'Phiên đã hết hạn, vui lòng đăng nhập lại.'
      : undefined;

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[44%_1fr]">
      <aside className="hidden flex-col justify-between bg-brand-deep p-12 text-surface lg:flex">
        <p className="flex items-center gap-3 font-bold">
          <Sparkles aria-hidden="true" className="size-6" /> AI Solutions Hub
        </p>
        <div>
          <p className="text-4xl leading-tight font-bold">Thư viện giải pháp AI của bạn</p>
          <ul className="mt-6 flex flex-col gap-3">
            {BENEFITS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3">
                <Icon aria-hidden="true" className="size-5 shrink-0 text-lime" /> {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm">Google Sheets là nguồn dữ liệu mẫu</p>
      </aside>
      <main className="flex min-h-dvh items-center justify-center px-4 py-10">
        <div className="w-full max-w-[400px]">
          <p className="mb-6 flex items-center gap-3 font-bold lg:hidden">
            <Sparkles aria-hidden="true" className="size-6 text-brand" /> AI Solutions Hub
          </p>
          <h1 className="mb-4 text-2xl font-bold">Đăng nhập</h1>
          <LoginForm next={safeNext(params.next)} notice={notice} />
        </div>
      </main>
    </div>
  );
}
