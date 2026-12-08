import type { Metadata } from 'next';
import { sans } from '@/lib/fonts';
import './globals.css';

export const metadata: Metadata = {
  title: 'AI Solutions Hub',
  description: 'Khám phá, đánh giá và quản lý giải pháp AI cho doanh nghiệp.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi" className={sans.variable}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
