-- 見積の形式（standard＝スラリー系機械撹拌式深層混合処理工法、manual＝手入力）と手入力用の内訳
ALTER TABLE "estimates" ADD COLUMN "format" TEXT NOT NULL DEFAULT 'standard';
ALTER TABLE "estimates" ADD COLUMN "manual_json" JSONB;

-- 見積条件文を METHOD_1（見積の形式）ごとに持つ。既存の条件文は standard
ALTER TABLE "m_condition_template" ADD COLUMN "format" TEXT NOT NULL DEFAULT 'standard';
