# 山形営業所 見積管理（ウルトラコラム工法 見積システム）

元Excel「ウルトラコラム工法見積書_Ver2025.1217.xlsx」と同じ計算を、ブラウザで入力・保存・PDF出力できるWebアプリ。
仕様は「ウルトラコラム工法 見積システム プログラム要領書.docx」による。

## 必要なもの

- Node.js 20 以上
- PostgreSQL 14 以上（`docker compose up -d` で開発用DBを起動できる）

## セットアップ

```powershell
npm install
Copy-Item .env.example .env      # DATABASE_URL・SESSION_SECRET・ADMIN_* を設定
npx prisma migrate dev --name init
npm run db:seed                  # マスタ初期値と初期管理者
npm run playwright:install       # PDF生成用のヘッドレスChrome
npm run dev                      # http://localhost:3000
```

- 見積条件文の初期値（元Excel「見積条件」シートの①〜⑱）は要領書に本文がないため、`prisma/condition-templates.json` に文字列の配列で入れてから seed するか、マスタ管理画面で登録する。
- PDF用フォント（IPAex明朝・ゴシック）は `public/fonts/` に置く。

## Vercel へのデプロイ

1. **DBを用意**：Vercel の Storage から Neon（Postgres）をシンガポール（sin1）で追加する。
2. **PDF保存先を用意**：AWS S3 か Cloudflare R2 のバケットを作る（未設定だと発行済みPDFは /tmp に一時保存され、後で消える）。
3. **フォントを置く**：`public/fonts/ipaexm.ttf`・`ipaexg.ttf` を必ずコミットする（Vercel のサーバーには日本語フォントが無く、無いとPDFが文字化けする）。社印（印影）はDBの社印マスタ（マスタ管理「社印」タブ）。初期画像は `prisma/stamps/` から seed で取り込む。
4. **Vercel にリポジトリをインポート**し、Environment Variables に設定：

   | 変数 | 値 |
   |---|---|
   | `DATABASE_URL` | プール接続のURL（Neon は `-pooler` 付きホスト。末尾に `&pgbouncer=true` を付ける） |
   | `DIRECT_URL` | 直接接続のURL（マイグレーション用） |
   | `SESSION_SECRET` | 32文字以上のランダム文字列（ローカルと別にする） |
   | `S3_BUCKET` `S3_REGION` `S3_ENDPOINT` `S3_ACCESS_KEY_ID` `S3_SECRET_ACCESS_KEY` | PDF保存先（R2 は `S3_ENDPOINT` に `https://<アカウントID>.r2.cloudflarestorage.com`、`S3_REGION=auto`） |

5. **デプロイ**：ビルド時に `vercel-build`（`prisma generate` → `prisma migrate deploy` → `next build`）が走り、マイグレーションも適用される。
6. **初期データ**：手元から本番DBに向けて1回だけ seed する。
   ```powershell
   $env:DATABASE_URL="<DIRECT_URL の値>"; $env:DIRECT_URL=$env:DATABASE_URL
   $env:ADMIN_EMAIL="..."; $env:ADMIN_PASSWORD="..."; $env:ADMIN_NAME="管理者"
   npm run db:seed
   ```

補足
- PDF生成は Vercel では `@sparticuz/chromium`（サーバーレス用Chromium）を使う（`src/lib/server/pdf.ts`）。関数はシンガポール（sin1。Neon に東京リージョンが無いためDBと合わせる）・メモリ2GB・最大60秒（`vercel.json`）。
- フォント・印影・Chromium は `next.config.mjs` の `outputFileTracingIncludes` でPDF関数に同梱している。
- Excel取込のファイルは 4.5MB まで（Vercel の上限）。

## テスト

```powershell
npm test                                   # 計算モジュール（要領書10章 TC-01〜06）
npx vitest run src/lib/calc/calc.test.ts -t "TC-01"
npm run typecheck
```
