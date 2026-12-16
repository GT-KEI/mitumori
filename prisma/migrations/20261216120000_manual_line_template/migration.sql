-- 内訳明細書（手入力用）の初期表示。METHOD_2（工法）ごと、適用開始日ごとの全件セット
CREATE TABLE "m_manual_line_template" (
    "id" SERIAL NOT NULL,
    "method_name" TEXT NOT NULL,
    "sort_no" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "spec" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "qty" DECIMAL(14,3),
    "unit_price" DECIMAL(14,0),
    "amount" DECIMAL(14,0),
    "remark" TEXT NOT NULL,
    "valid_from" DATE NOT NULL,

    CONSTRAINT "m_manual_line_template_pkey" PRIMARY KEY ("id")
);
