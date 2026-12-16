-- 工法表記を会社情報（m_company の METHOD_0〜2）から分けて、専用のマスタにする。適用開始日は持たない。
-- m_company の METHOD_ の行は残す（新しい版では使わない）

-- METHOD_0＝新規作成の既定の形式、METHOD_2＝GT⇔ES見積形式の既定の工法
CREATE TABLE "m_method_setting" (
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    CONSTRAINT "m_method_setting_pkey" PRIMARY KEY ("code")
);

-- 手入力の METHOD_1 と、その下の METHOD_2
CREATE TABLE "m_manual_method" (
    "id" SERIAL NOT NULL,
    "method1_name" TEXT NOT NULL,
    "method_name" TEXT NOT NULL,
    "sort_no" INTEGER NOT NULL,
    CONSTRAINT "m_manual_method_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "m_manual_method_method1_name_method_name_key" ON "m_manual_method"("method1_name", "method_name");

-- いま適用中の値を引き継ぐ
INSERT INTO "m_method_setting" ("code", "name")
SELECT DISTINCT ON ("code") "code", "name"
FROM "m_company"
WHERE "code" IN ('METHOD_0', 'METHOD_2') AND "valid_from" <= (now() AT TIME ZONE 'Asia/Tokyo')::date
ORDER BY "code", "valid_from" DESC;

-- 手入力の一覧の初期値：これまで選べた3工法。既定の工法だったものを先頭にする（先頭が新規作成の既定になる）
INSERT INTO "m_manual_method" ("method1_name", "method_name", "sort_no")
SELECT 'スラリー系機械撹拌式深層混合処理工法', v."name",
       row_number() OVER (ORDER BY (v."name" = COALESCE((SELECT "name" FROM "m_method_setting" WHERE "code" = 'METHOD_2'), '')) DESC, v."no")
FROM (VALUES
  (1, 'ウルトラコラム工法(GBRC 性能証明 第08-06号)'),
  (2, 'GIコラム-S工法(GBRC 性能証明 第18-01号 改1)'),
  (3, '一般柱状改良工法')
) AS v("no", "name");

-- 手入力用の見積・見積条件文・内訳明細書に METHOD_1 を持たせる。登録済みのものは上の METHOD_1 に入れる
ALTER TABLE "estimates" ADD COLUMN "method1_name" TEXT NOT NULL DEFAULT '';
ALTER TABLE "m_condition_template" ADD COLUMN "method1_name" TEXT NOT NULL DEFAULT '';
ALTER TABLE "m_manual_line_template" ADD COLUMN "method1_name" TEXT NOT NULL DEFAULT '';
UPDATE "estimates" SET "method1_name" = 'スラリー系機械撹拌式深層混合処理工法' WHERE "format" = 'manual';
UPDATE "m_condition_template" SET "method1_name" = 'スラリー系機械撹拌式深層混合処理工法' WHERE "format" = 'manual';
UPDATE "m_manual_line_template" SET "method1_name" = 'スラリー系機械撹拌式深層混合処理工法';
