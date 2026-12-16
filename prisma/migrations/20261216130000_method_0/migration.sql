-- 見積の形式の判定を METHOD_1 から分けて METHOD_0 で行う。今の METHOD_1 と同じ内容で、適用開始日ごとに作る
INSERT INTO "m_company" ("code", "name", "address", "tel", "fax", "valid_from")
SELECT 'METHOD_0', "name", "address", "tel", "fax", "valid_from"
FROM "m_company"
WHERE "code" = 'METHOD_1'
ON CONFLICT ("code", "valid_from") DO NOTHING;
