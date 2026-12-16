-- GT⇔ES見積形式の METHOD_2 も追加・修正・削除できるよう、工法の一覧を見積の形式ごとに持つ
ALTER TABLE "m_manual_method" RENAME TO "m_method";
ALTER TABLE "m_method" RENAME CONSTRAINT "m_manual_method_pkey" TO "m_method_pkey";
ALTER SEQUENCE "m_manual_method_id_seq" RENAME TO "m_method_id_seq";
ALTER TABLE "m_method" ADD COLUMN "format" TEXT NOT NULL DEFAULT 'manual';
ALTER TABLE "m_method" ALTER COLUMN "format" DROP DEFAULT;
DROP INDEX "m_manual_method_method1_name_method_name_key";
CREATE UNIQUE INDEX "m_method_format_method1_name_method_name_key" ON "m_method"("format", "method1_name", "method_name");

-- 初期値はこれまでの3工法。既定の工法だったものを先頭にする（先頭が新規作成の既定になる）
INSERT INTO "m_method" ("format", "method1_name", "method_name", "sort_no")
SELECT 'standard', '', v."name",
       row_number() OVER (ORDER BY (v."name" = COALESCE((SELECT "name" FROM "m_method_setting" WHERE "code" = 'METHOD_2'), '')) DESC, v."no")
FROM (VALUES
  (1, 'ウルトラコラム工法(GBRC 性能証明 第08-06号)'),
  (2, 'GIコラム-S工法(GBRC 性能証明 第18-01号 改1)'),
  (3, '一般柱状改良工法')
) AS v("no", "name");
DELETE FROM "m_method_setting" WHERE "code" = 'METHOD_2';
