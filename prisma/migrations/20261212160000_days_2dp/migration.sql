-- 日数4項目を小数2桁にする
ALTER TABLE "estimate_params" ALTER COLUMN "improve_days" SET DATA TYPE DECIMAL(10,2);
ALTER TABLE "estimate_params" ALTER COLUMN "setup_days" SET DATA TYPE DECIMAL(10,2);
ALTER TABLE "estimate_params" ALTER COLUMN "test_pile_days" SET DATA TYPE DECIMAL(10,2);
ALTER TABLE "estimate_params" ALTER COLUMN "removal_days" SET DATA TYPE DECIMAL(10,2);