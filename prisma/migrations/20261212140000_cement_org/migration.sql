-- 固化材単価（原価）を種類別に：有機質土用固化材（CEMENT_ORG）の行を、登録済みの各適用開始日のセットに追加する。
-- 初期値は同じセットの CEMENT（六価クロム対応型）と同額。金額はマスタ管理画面で変更する。
INSERT INTO "m_test_price" ("code", "name", "price", "unit", "valid_from")
SELECT 'CEMENT_ORG', '固化材単価（原価）有機質土用固化材', t."price", t."unit", t."valid_from"
FROM "m_test_price" t
WHERE t."code" = 'CEMENT'
  AND NOT EXISTS (
    SELECT 1 FROM "m_test_price" x WHERE x."code" = 'CEMENT_ORG' AND x."valid_from" = t."valid_from"
  );
