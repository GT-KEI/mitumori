-- 見積条件文を METHOD_1（format）と METHOD_2（工法）ごとに持つ。手入力用は工法が自由入力なので空文字の1区分
ALTER TABLE "m_condition_template" ADD COLUMN "method_name" TEXT NOT NULL DEFAULT '';

-- 既存の条件文（全工法共通だった）を、それぞれの工法の分として写す
INSERT INTO "m_condition_template" ("sort_no", "text", "valid_from", "format", "method_name")
SELECT c."sort_no", c."text", c."valid_from", c."format", m."name"
FROM "m_condition_template" c
CROSS JOIN (VALUES ('GIコラム-S工法(GBRC 性能証明 第18-01号 改1)'), ('一般柱状改良工法')) AS m("name")
WHERE c."format" = 'standard' AND c."method_name" = '';
UPDATE "m_condition_template" SET "method_name" = 'ウルトラコラム工法(GBRC 性能証明 第08-06号)'
WHERE "format" = 'standard' AND "method_name" = '';
