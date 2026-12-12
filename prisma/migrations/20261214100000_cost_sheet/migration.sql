-- 原価計算タブ（報国⇔GT 原価）の入力。列の配列を JSON で持つ
ALTER TABLE "estimates" ADD COLUMN "cost_sheet" JSONB NOT NULL DEFAULT '[]';
