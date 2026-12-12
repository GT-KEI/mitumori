-- 見積ごとの工法表記（鑑の2行目）
ALTER TABLE "estimates" ADD COLUMN "method_name" TEXT NOT NULL DEFAULT 'ウルトラコラム工法(GBRC 性能証明 第08-06号)';
