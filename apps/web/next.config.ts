import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  ...(process.env['NEXT_BUILD_STANDALONE'] === 'true' ? { output: 'standalone' as const } : {}),
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ['@clinica/shared', '@clinica/validations'],
};

export default nextConfig;
