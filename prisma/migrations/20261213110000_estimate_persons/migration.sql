-- 見積の原価担当・提出担当
ALTER TABLE "estimates" ADD COLUMN "cost_person" TEXT NOT NULL DEFAULT '';
ALTER TABLE "estimates" ADD COLUMN "submit_person" TEXT NOT NULL DEFAULT '';
