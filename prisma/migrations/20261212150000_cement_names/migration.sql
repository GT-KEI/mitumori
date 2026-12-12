-- 固化材単価（原価）の名称を固化材の種類名にする（初期値のままの行だけ。画面で変えた名称はそのまま）
UPDATE "m_test_price" SET "name" = '六価クロム対応型固化材'
WHERE "code" = 'CEMENT' AND "name" IN ('固化材単価（原価）', '固化材単価（原価）六価クロム対応型固化材');
UPDATE "m_test_price" SET "name" = '有機質土用固化材'
WHERE "code" = 'CEMENT_ORG' AND "name" = '固化材単価（原価）有機質土用固化材';
