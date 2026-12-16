# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 応答ルール

- 返答は日本語で、簡潔に書くこと。

## 概要

ウルトラコラム工法の見積システム（Next.js 14 App Router ＋ TypeScript ＋ Prisma/PostgreSQL ＋ Playwright PDF）。
仕様の正は `ウルトラコラム工法 見積システム プログラム要領書.docx`。完成条件は「元Excelと計算結果が1円単位で一致」。

## コマンド

- `npm run dev` / `npm run build` / `npm run typecheck`
- `npm test`（vitest）。単体：`npx vitest run src/lib/calc/calc.test.ts -t "TC-01"`
- DB：`npx prisma migrate dev`、`npm run db:seed`（マスタ初期値＋ADMIN_* の管理者）
- PDF：`npm run playwright:install` が必要

## 構成の要点

- **計算は `src/lib/calc/` の純粋関数 `calculate(input, master)` だけ**。画面（即時再計算）とサーバー（保存時の再計算＝正）が同じコードを使う。計算式を画面やAPIに書かない。
  - 流れ：数量算定 `quantity.ts` → 原価 `cost.ts` → 提出・利益 `index.ts`
  - Decimal（decimal.js）で計算し、出力時だけ number に変換。円周率は 3.14。Excel の INT は floor、INT(x+0.99…) は ceil。
  - 計算を変えたら `calc.test.ts`（要領書10章の期待値）を必ず通す。
- **単価スナップショット**：見積は作成時のマスタを `estimate_price_snapshot` に持ち、以後の計算はそれを使う（マスタ改定で過去見積が変わらない）。「複製」「最新の単価で保存」のときだけ最新マスタを取り直す。
- **マスタ**は `valid_from` ごとの全件セット。有効なのは指定日以前で最新の valid_from のセット（`src/lib/server/masters.ts`）。
- **マスタ管理画面**のタブは使う見積の形式で「共通／GT⇔ES見積形式／手入力用」に分類する（`src/app/masters/page.tsx` の `GROUPS`）。見積条件文は形式ごとに内容が違うので両方に出す。選択1・選択2 は GT⇔ES見積形式では METHOD_0（分類で決まる）・METHOD_2、手入力用では METHOD_1・METHOD_2。
- **保存** `src/lib/estimate/service.ts`：楽観ロック（version 不一致で 409）、保存ごとに `estimate_versions` に全内容JSON、下書きは `draft_json`（版は増やさない）、削除は論理削除。
- **権限**：admin / editor / viewer。viewer には掛率・NET・利益・原価・帳票C を返さない。API側で `redactInput`/`redactResult`（`src/lib/estimate/view.ts`）と `checkKinds` で除去する。画面で隠すだけにしない。
- **帳票** `src/lib/report/templates.ts`：A〜F の HTML を生成し、プレビュー（`/api/estimates/[id]/report`）と PDF（`src/lib/server/pdf.ts`）で共用。数量0の行は帳票から省く。
- 認証は jose の JWT Cookie（30分スライディング、`src/middleware.ts`）。route handler では `requireUser(roles)` を使い、`handle()` で包んで `HttpError` を JSON 化する。
- `src/app/api/**` のルートハンドラは Next 14 の同期 `params` を前提にしている。
- **Vercel 対応**：`process.env.VERCEL` のとき PDF は `@sparticuz/chromium` で起動、PDF保存は S3 未設定なら `/tmp`。fs で読むファイル（`public/fonts`）は `next.config.mjs` の `outputFileTracingIncludes` に足すこと。Prisma は `DATABASE_URL`（プール）＋`DIRECT_URL`（マイグレーション）。
- **社印**は DB の `m_stamp`（会社コードごとに1枚、適用開始日なし）。`src/lib/server/stamps.ts`、API `/api/stamps`、画面 `src/components/StampMaster.tsx`。帳票は `stampDataUris` で data URI 化して埋め込む。
- **原価計算タブ**（③、手入力用は④、報国⇔GT 原価.xlsx 相当）は見積金額とは独立した社内用の集計。入力は `estimates.cost_sheet`（JSON の列配列、最大10列、円）、計算は `src/lib/calc/costSheet.ts`（行の並び `COST_SHEET_ROWS` を画面と帳票H で共用）。viewer には返さない。
- **EXCEL出力** `src/lib/report/excel.ts`（exceljs）：帳票 A〜H を1シートずつ値と書式で作る（計算式なし）。画面は PDF出力と共通の `src/components/ReportOutput.tsx`、API `/api/estimates/[id]/excel`。帳票の項目を変えたら templates.ts と excel.ts の両方を直すこと。画像の位置は exceljs の小数指定がずれるので `placeImage`（px→EMU）で置く。
- **見積の形式** `estimates.format`（`standard`＝GT⇔ES見積形式／`manual`＝手入力用、一般見積書ひな形.xlsx 相当）。新規作成時に選び、以後は変えない（`service.ts` の `withFormat` で強制）。METHOD_0 の選択肢（`METHOD0_NAMES`：GT⇔ES見積形式／手入力）と1対1。見積条件文 `m_condition_template` は format・method1_name（GT⇔ES見積形式は空）・method_name の組ごとに別セット。手入力用で未登録の工法は GT⇔ES見積形式の同じ工法の条件文を使う（`loadMasterSnapshot`）。初期文は `conditionsOf(master, basic)` で取り、①基本情報で工法を変えると条件文も替わる。
  - **工法表記マスタ**（会社情報とは別、適用開始日なし）：画面での名称は METHOD_0＝見積分類、METHOD_1＝工法説明1、METHOD_2＝工法説明2（コード・DB では METHOD_ のまま）。`src/lib/server/methods.ts`、API `/api/methods`、画面 `src/components/MethodMaster.tsx`。`m_method_setting` に METHOD_0（新規作成の既定の形式）、`m_method` に形式ごとの工法（先頭が新規作成の既定）。GT⇔ES見積形式は METHOD_1 が固定（`STANDARD_METHOD1`、DBでは空）で METHOD_2 を、手入力は METHOD_1 とその下の METHOD_2 を追加・修正・削除できる（`OPTIONS.methodName` は初期値と、一覧を持たない古い見積の選択肢）。名称の修正では条件文・内訳明細書のキーも移し、削除では残す。スナップショットでは `companies` の METHOD_0〜2 と `standardMethods`／`manualMethods` に入る。`m_company` に残る METHOD_ の行は分ける前のもので使わない。
  - 手入力用の見積は METHOD_1（`estimates.method1_name`、`basic.method1Name`）と METHOD_2（`methodName`）の両方を選ぶ。工法はどちらの形式でもマスタから消えることがあるので、保存時に一覧とは照合しない。
  - 手入力用の見積内訳の初期表示はマスタ「内訳明細書」`m_manual_line_template`（手入力だけ、METHOD_1 と METHOD_2 の組ごとに別セット。API の種類は `manual-line`、単価を含むので viewer には返さない）。`manualLinesOf(master, basic)` で取り、未登録の工法は空欄の明細15行。行数は最大45行で、帳票 J は `manualPages` で必ず1ページ15行にそろえる（合計は最後のページ）。工法を変えると内訳も替わる（入力済みなら確認）。入力表 `ManualLinesTable.tsx` は見積とマスタ画面で共用。見積の③から「マスタの内訳明細書に保存」（管理者だけ、その日の適用で登録）もできる。
  - 手入力用の入力は `estimates.manual_json`（行の種別：見出し・明細・小計・累計＋値引き）、計算は `src/lib/calc/manual.ts`（`calculate()` が format で分岐し、`submit.total` に御見積金額を入れる）。②数量算定は GT⇔ES見積形式と共通の画面・計算だが任意の入力で、内訳の金額には使わない（`params` は `QUANTITY_PARAMS` だけ保存し、他は既定値）。画面は `ManualTab.tsx`、帳票は I（表紙）・J（内訳明細書）・F・G と、社内用の H（原価計算タブはGT⇔ES見積形式と共通。セット「御見積書」には H を入れない）。表紙 I の御見積金額の下の「当社NET(税抜)」（＝原価計算の原価計）は `genka=1` のときだけ（既定はオフ、viewer には常に出さない）。担当者の名称は形式で違う（`personCaption`）：`submitPerson`＝営業担当／手入力用は見積担当、`costPerson`＝現場担当／手入力用は積算担当。表紙 I の自社名は出力のたびに `issuer=` で選ぶ（`ISSUERS`：グランドテック山形営業所（既定。GT と GT_YAMAGATA）／グランドテック本社（GT だけ）／遠藤ソイル。社印もその会社）。出せる帳票は `kindsOf(format)` で決め、サーバー側でも確認する。
