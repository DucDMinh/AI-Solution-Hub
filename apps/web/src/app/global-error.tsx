'use client';

import * as React from 'react';
import { LIBRARY_PATH } from '@/lib/library-paths';

/** Trang lỗi toàn cục khi layout gốc không render được; Next yêu cầu có <html>/<body>. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="vi">
      <body style={{ margin: 0, fontFamily: 'system-ui, sans-serif', background: '#f7f6f2', color: '#1f2937' }}>
        <main style={{ maxWidth: 560, margin: '0 auto', padding: '64px 16px', textAlign: 'center' }}>
          <h1 style={{ fontSize: 24, marginBottom: 8 }}>Đã xảy ra lỗi</h1>
          <p style={{ color: '#4b5563', marginBottom: 24 }}>
            Không tải được trang. Thử lại hoặc quay về Thư viện giải pháp.
          </p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={reset}
              style={{ minHeight: 44, padding: '0 16px', borderRadius: 8, border: 0, background: '#1f4d3f', color: '#fff', cursor: 'pointer' }}
            >
              Thử lại
            </button>
            <a
              href={LIBRARY_PATH}
              style={{ display: 'inline-flex', minHeight: 44, alignItems: 'center', padding: '0 16px', borderRadius: 8, border: '1px solid #d1d5db', color: '#1f2937', textDecoration: 'none' }}
            >
              Về Thư viện
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
