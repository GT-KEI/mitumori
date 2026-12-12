-- 担当者印マスタ
CREATE TABLE "m_person_stamp" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "updated_by" INTEGER,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "m_person_stamp_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "m_person_stamp_name_key" ON "m_person_stamp"("name");