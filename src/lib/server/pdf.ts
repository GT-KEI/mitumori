// HTML帳票 → PDF（ヘッドレスChrome / Playwright）
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium, type Browser } from 'playwright';

/**
 * Vercel（サーバーレス）では Playwright 同梱の Chromium が使えないので、
 * @sparticuz/chromium のサーバーレス用 Chromium を起動する。ローカルは npm run playwright:install の Chromium。
 */
async function launch(): Promise<Browser> {
  if (process.env.VERCEL) {
    const { default: serverless } = await import('@sparticuz/chromium');
    return chromium.launch({ executablePath: await serverless.executablePath(), args: serverless.args });
  }
  return chromium.launch({ args: ['--no-sandbox'] });
}

let browserPromise: Promise<Browser> | null = null;
async function browser() {
  if (browserPromise) {
    const b = await browserPromise.catch(() => null);
    if (b?.isConnected()) return b;
    browserPromise = null;
  }
  browserPromise = launch().catch((e) => {
    browserPromise = null;
    throw e;
  });
  return browserPromise;
}

const ORIGIN = 'http://report.local';
const FONT_DIR = path.resolve(process.cwd(), 'public', 'fonts');

/**
 * HTML を仮想オリジンで開き、/fonts/* はディスクから返す（IPAexフォントをPDFに埋め込むため）。
 * フォントファイルが無い場合は OS のフォントで代替される（Vercel には日本語フォントが無いので必須）。
 */
export async function htmlToPdf(html: string): Promise<Buffer> {
  const b = await browser();
  // 印刷と同じ幅で組む（A4横 297mm − 左右余白 36mm ＝ 261mm ≒ 986px）。fitCells の計測を PDF と一致させるため
  const ctx = await b.newContext({ viewport: { width: 986, height: 1400 } });
  try {
    const page = await ctx.newPage();
    await page.route(`${ORIGIN}/**`, async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/') {
        return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
      }
      if (url.pathname.startsWith('/fonts/')) {
        const name = path.basename(url.pathname);
        try {
          const body = await readFile(path.join(FONT_DIR, name));
          return route.fulfill({ status: 200, contentType: 'font/ttf', body });
        } catch {
          return route.fulfill({ status: 404, body: '' });
        }
      }
      return route.fulfill({ status: 404, body: '' });
    });
    await page.emulateMedia({ media: 'print' });
    await page.goto(`${ORIGIN}/`, { waitUntil: 'load' });
    await page.evaluate(async () => {
      await document.fonts.ready;
      // 内訳明細書：はみ出すセルの文字を縮めて1行に収める（templates.ts の FIT_SCRIPT）
      (window as unknown as { __fitCells?: () => void }).__fitCells?.();
    });
    const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
    return Buffer.from(pdf);
  } finally {
    await ctx.close();
  }
}
