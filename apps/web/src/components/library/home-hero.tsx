import * as React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

/**
 * Banner Home (R-54): ảnh banner trích từ bản xem trước (Q2) + đúng một nút
 * "Khám phá thư viện" sang `/solutions`. Thư viện không có khối này.
 */
export function HomeHero() {
  return (
    // Theo cột trái (@container, CR-073): bảng xem nhanh mở làm cột hẹp hơn viewport.
    <section className="relative isolate mb-5 overflow-hidden rounded-[var(--radius-2xl)] bg-[linear-gradient(100deg,#1d2058_0%,#232a6e_45%,#1b2160_100%)] px-5 py-7 text-white @min-[40rem]:px-11 @min-[40rem]:pt-10">
      <Image
        src="/brand/hero.jpg"
        alt=""
        width={480}
        height={232}
        className="pointer-events-none absolute inset-y-0 right-0 -z-10 h-full w-auto max-w-none [mask-image:linear-gradient(90deg,transparent,#000_26%)]"
      />
      <h1 className="text-[clamp(1.75rem,1.35rem+1.4vw,2.1875rem)] leading-tight font-extrabold tracking-tight">
        AI Solutions Hub
      </h1>
      <p className="mt-1.5 max-w-[420px] @max-[44rem]:max-w-[17rem] text-sm leading-[1.85] text-[#eceefe]">
        Khám phá, đánh giá và ứng dụng các giải pháp AI vào công việc tại NTA Solution
      </p>
      <div className="mt-4">
        <Link
          href="/solutions"
          className="inline-flex h-11 items-center gap-2 rounded-[var(--radius-md)] bg-[image:var(--grad)] px-5 text-sm font-semibold whitespace-nowrap text-white hover:brightness-110 focus-visible:outline-2 focus-visible:outline-white"
        >
          Khám phá thư viện
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
    </section>
  );
}
