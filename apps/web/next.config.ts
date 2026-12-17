import type { NextConfig } from 'next';

const apiBaseUrl = process.env.API_BASE_URL || 'http://localhost:4000';

const nextConfig: NextConfig = {
  // CR-068: `/` là Home, Thư viện ở /solutions. Link danh sách cũ `/?cờ` sang Thư viện; Next tự giữ query.
  // Mỗi cờ một rule vì các điều kiện trong `has` phải cùng đúng.
  async redirects() {
    return [
      ...['shortlisted', 'liked', 'read'].map((key) => ({
        source: '/',
        has: [{ type: 'query' as const, key, value: '(?:1|true)' }],
        destination: '/solutions',
        permanent: false,
      })),
      // Không còn đăng nhập (CR-004): bookmark cũ về thư viện.
      { source: '/login', destination: '/', permanent: false },
      { source: '/account', destination: '/', permanent: false },
    ];
  },
  // Proxy API cùng origin: client gọi /api tương đối, không cần CORS.
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiBaseUrl}/api/:path*` }];
  },
};

export default nextConfig;
