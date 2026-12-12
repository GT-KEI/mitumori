-- 日数を小数1桁まで入力できるようにする（整数 → DECIMAL(10,1)。既存値はそのまま変換される）
ALTER TABLE "estimate_params"
  ALTER COLUMN "improve_days" SET DATA TYPE DECIMAL(10,1),
  ALTER COLUMN "setup_days" SET DATA TYPE DECIMAL(10,1),
  ALTER COLUMN "test_pile_days" SET DATA TYPE DECIMAL(10,1),
  ALTER COLUMN "removal_days" SET DATA TYPE DECIMAL(10,1);
