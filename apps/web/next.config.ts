import type { NextConfig } from 'next';

const apiBaseUrl = process.env.API_BASE_URL || 'http://localhost:4000';

const nextConfig: NextConfig = {
  // Spec ghi URL shortlist là /solutions?shortlisted=1 nhưng Library nằm ở /. Next tự giữ query;
  // source khớp đúng path nên /solutions/:id không bị ảnh hưởng.
  async redirects() {
    return [
      { source: '/solutions', destination: '/', permanent: false },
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
