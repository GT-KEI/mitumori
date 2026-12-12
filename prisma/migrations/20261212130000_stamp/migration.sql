-- 社印（電子印）マスタ
CREATE TABLE "m_stamp" (
    "code" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "updated_by" INTEGER,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "m_stamp_pkey" PRIMARY KEY ("code")
);
