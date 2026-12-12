-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "disabled" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "estimates" (
    "id" SERIAL NOT NULL,
    "estimate_no" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT '下書き',
    "cost_addressee" TEXT NOT NULL,
    "customer_name" TEXT NOT NULL,
    "submit_date" DATE NOT NULL,
    "project_name" TEXT NOT NULL,
    "project_site" TEXT NOT NULL,
    "payment_terms" TEXT NOT NULL,
    "validity" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "draft_json" JSONB,
    "draft_saved_at" TIMESTAMP(3),
    "created_by" INTEGER NOT NULL,
    "updated_by" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "estimates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "estimate_quantity_rows" (
    "id" SERIAL NOT NULL,
    "estimate_id" INTEGER NOT NULL,
    "row_no" INTEGER NOT NULL,
    "location" TEXT NOT NULL DEFAULT '',
    "diameter_mm" INTEGER,
    "piles" INTEGER,
    "drill_len_m" DECIMAL(10,4),
    "improve_len_m" DECIMAL(10,4),
    "additive_kg_m3" INTEGER,
    "note" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "estimate_quantity_rows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "estimate_params" (
    "estimate_id" INTEGER NOT NULL,
    "soil_ratio" DECIMAL(10,4) NOT NULL,
    "loss_ratio" DECIMAL(10,4) NOT NULL,
    "wc_ratio" DECIMAL(10,4) NOT NULL,
    "improve_days" INTEGER NOT NULL,
    "setup_days" INTEGER NOT NULL,
    "test_pile_days" INTEGER NOT NULL,
    "removal_days" INTEGER NOT NULL,
    "machine_code" TEXT NOT NULL,
    "bh_code" TEXT NOT NULL,
    "test1_code" TEXT NOT NULL,
    "test2_code" TEXT NOT NULL,
    "cement_type" TEXT NOT NULL,
    "silo_count" INTEGER NOT NULL,
    "transport_count" INTEGER NOT NULL,
    "setup_count" INTEGER NOT NULL,
    "bh_count" INTEGER NOT NULL,
    "sample_count" INTEGER NOT NULL,
    "sample_note" TEXT NOT NULL,
    "test1_count" INTEGER NOT NULL,
    "test2_count" INTEGER NOT NULL,
    "ucs_count" INTEGER NOT NULL,
    "resist_count" INTEGER NOT NULL,
    "overhead_rate" DECIMAL(10,4) NOT NULL,
    "gt_net" DECIMAL(14,2) NOT NULL,
    "gt_rate" DECIMAL(10,4) NOT NULL,
    "endo_rate" DECIMAL(10,4) NOT NULL,
    "agreed_rate" DECIMAL(10,4) NOT NULL,
    "cement_submit_price" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "estimate_params_pkey" PRIMARY KEY ("estimate_id")
);

-- CreateTable
CREATE TABLE "estimate_price_snapshot" (
    "estimate_id" INTEGER NOT NULL,
    "master_json" JSONB NOT NULL,

    CONSTRAINT "estimate_price_snapshot_pkey" PRIMARY KEY ("estimate_id")
);

-- CreateTable
CREATE TABLE "estimate_results" (
    "estimate_id" INTEGER NOT NULL,
    "result_json" JSONB NOT NULL,
    "cost_total" DECIMAL(14,2) NOT NULL,
    "submit_total" DECIMAL(14,2) NOT NULL,
    "endo_net" DECIMAL(14,2) NOT NULL,
    "profit" DECIMAL(14,2) NOT NULL,
    "final_profit" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "estimate_results_pkey" PRIMARY KEY ("estimate_id")
);

-- CreateTable
CREATE TABLE "estimate_conditions" (
    "id" SERIAL NOT NULL,
    "estimate_id" INTEGER NOT NULL,
    "sort_no" INTEGER NOT NULL,
    "text" TEXT NOT NULL,

    CONSTRAINT "estimate_conditions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "estimate_versions" (
    "id" SERIAL NOT NULL,
    "estimate_id" INTEGER NOT NULL,
    "version" INTEGER NOT NULL,
    "snapshot_json" JSONB NOT NULL,
    "submit_total" DECIMAL(14,2) NOT NULL,
    "saved_by" INTEGER NOT NULL,
    "saved_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "estimate_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "estimate_pdfs" (
    "id" SERIAL NOT NULL,
    "estimate_id" INTEGER NOT NULL,
    "version" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "file_path" TEXT NOT NULL,
    "created_by" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "estimate_pdfs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "m_unit_price" (
    "id" SERIAL NOT NULL,
    "diameter_mm" INTEGER NOT NULL,
    "improve_price" DECIMAL(14,2) NOT NULL,
    "empty_price" DECIMAL(14,2) NOT NULL,
    "head_price" DECIMAL(14,2) NOT NULL,
    "valid_from" DATE NOT NULL,

    CONSTRAINT "m_unit_price_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "m_machine" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "transport_fee" DECIMAL(14,2) NOT NULL,
    "assembly_fee" DECIMAL(14,2) NOT NULL,
    "daily_rate" DECIMAL(14,2) NOT NULL,
    "valid_from" DATE NOT NULL,

    CONSTRAINT "m_machine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "m_backhoe" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "transport_fee" DECIMAL(14,2) NOT NULL,
    "daily_rate" DECIMAL(14,2) NOT NULL,
    "valid_from" DATE NOT NULL,

    CONSTRAINT "m_backhoe_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "m_test_price" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "price" DECIMAL(14,4) NOT NULL,
    "unit" TEXT NOT NULL,
    "valid_from" DATE NOT NULL,

    CONSTRAINT "m_test_price_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "m_company" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT NOT NULL DEFAULT '',
    "tel" TEXT NOT NULL DEFAULT '',
    "fax" TEXT NOT NULL DEFAULT '',
    "valid_from" DATE NOT NULL,

    CONSTRAINT "m_company_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "m_condition_template" (
    "id" SERIAL NOT NULL,
    "sort_no" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "valid_from" DATE NOT NULL,

    CONSTRAINT "m_condition_template_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER,
    "action" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "detail" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "estimates_estimate_no_key" ON "estimates"("estimate_no");

-- CreateIndex
CREATE UNIQUE INDEX "estimate_quantity_rows_estimate_id_row_no_key" ON "estimate_quantity_rows"("estimate_id", "row_no");

-- CreateIndex
CREATE UNIQUE INDEX "estimate_versions_estimate_id_version_key" ON "estimate_versions"("estimate_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "m_unit_price_diameter_mm_valid_from_key" ON "m_unit_price"("diameter_mm", "valid_from");

-- CreateIndex
CREATE UNIQUE INDEX "m_machine_code_valid_from_key" ON "m_machine"("code", "valid_from");

-- CreateIndex
CREATE UNIQUE INDEX "m_backhoe_code_valid_from_key" ON "m_backhoe"("code", "valid_from");

-- CreateIndex
CREATE UNIQUE INDEX "m_test_price_code_valid_from_key" ON "m_test_price"("code", "valid_from");

-- CreateIndex
CREATE UNIQUE INDEX "m_company_code_valid_from_key" ON "m_company"("code", "valid_from");

-- AddForeignKey
ALTER TABLE "estimate_quantity_rows" ADD CONSTRAINT "estimate_quantity_rows_estimate_id_fkey" FOREIGN KEY ("estimate_id") REFERENCES "estimates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "estimate_params" ADD CONSTRAINT "estimate_params_estimate_id_fkey" FOREIGN KEY ("estimate_id") REFERENCES "estimates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "estimate_price_snapshot" ADD CONSTRAINT "estimate_price_snapshot_estimate_id_fkey" FOREIGN KEY ("estimate_id") REFERENCES "estimates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "estimate_results" ADD CONSTRAINT "estimate_results_estimate_id_fkey" FOREIGN KEY ("estimate_id") REFERENCES "estimates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "estimate_conditions" ADD CONSTRAINT "estimate_conditions_estimate_id_fkey" FOREIGN KEY ("estimate_id") REFERENCES "estimates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "estimate_versions" ADD CONSTRAINT "estimate_versions_estimate_id_fkey" FOREIGN KEY ("estimate_id") REFERENCES "estimates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "estimate_pdfs" ADD CONSTRAINT "estimate_pdfs_estimate_id_fkey" FOREIGN KEY ("estimate_id") REFERENCES "estimates"("id") ON DELETE CASCADE ON UPDATE CASCADE;
