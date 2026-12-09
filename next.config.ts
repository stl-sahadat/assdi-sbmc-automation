import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  allowedDevOrigins: ['10.13.130.119', 'localhost', '127.0.0.1', '*.trycloudflare.com'],
  devIndicators: false,
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ['pdf-parse', 'bcryptjs', 'tesseract.js'],
};

export default nextConfig;
