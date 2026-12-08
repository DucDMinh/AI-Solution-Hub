import type { NextConfig } from 'next';

const apiBaseUrl = process.env.API_BASE_URL || 'http://localhost:4000';

const nextConfig: NextConfig = {
  // Spec ghi URL shortlist là /solutions?shortlisted=1 nhưng Library nằm ở /. Next tự giữ query;
  // source khớp đúng path nên /solutions/:id không bị ảnh hưởng.
  async redirects() {
    return [{ source: '/solutions', destination: '/', permanent: false }];
  },
  // Cùng origin với web để cookie session (SameSite=Lax) hoạt động.
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiBaseUrl}/api/:path*` }];
  },
};

export default nextConfig;
