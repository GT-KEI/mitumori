/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // サーバー専用の重いパッケージはバンドルせず Node から直接読む
    serverComponentsExternalPackages: ['playwright', 'playwright-core', '@sparticuz/chromium', 'exceljs', '@prisma/client', 'bcryptjs'],
    // Vercel：コードから fs で読むファイルを関数に同梱する（フォント・サーバーレス用 Chromium。社印は DB）
    outputFileTracingIncludes: {
      '/api/estimates/[id]/pdf': ['./public/fonts/**', './node_modules/@sparticuz/chromium/bin/**'],
    },
  },
};

export default nextConfig;
