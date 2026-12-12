/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // サーバー専用の重いパッケージはバンドルせず Node から直接読む
    serverComponentsExternalPackages: ['playwright', 'playwright-core', '@sparticuz/chromium', 'exceljs', '@prisma/client', 'bcryptjs'],
    // Vercel：コードから fs で読むファイルを関数に同梱する（フォント・印影・サーバーレス用 Chromium）
    outputFileTracingIncludes: {
      '/api/estimates/[id]/pdf': ['./public/fonts/**', './public/stamps/**', './node_modules/@sparticuz/chromium/bin/**'],
      '/api/estimates/[id]/report': ['./public/stamps/**'],
    },
  },
};

export default nextConfig;
