// Vercel のビルド：prisma generate → migrate deploy → next build
// DIRECT_URL が未設定なら、Neon 連携が作る直接接続のURL（DATABASE_URL_UNPOOLED など）を使う。
import { execSync } from 'node:child_process';

const env = process.env;
if (!env.DATABASE_URL) {
  console.error('環境変数 DATABASE_URL がありません。Vercel の Settings → Environment Variables で設定してください。');
  process.exit(1);
}
if (!env.DIRECT_URL) {
  const name = ['DATABASE_URL_UNPOOLED', 'POSTGRES_URL_NON_POOLING'].find((k) => env[k]) ?? 'DATABASE_URL';
  env.DIRECT_URL = env[name];
  console.log(`DIRECT_URL が未設定のため ${name} を使います`);
}
if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) {
  console.warn('警告：SESSION_SECRET が未設定か32文字未満です。このままではログインできません。');
}

for (const cmd of ['prisma generate', 'prisma migrate deploy', 'next build']) {
  console.log(`> ${cmd}`);
  execSync(`npx ${cmd}`, { stdio: 'inherit', env });
}
