-- CreateTable
CREATE TABLE "ServiceFailure" (
    "service" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "detail" TEXT NOT NULL,

    CONSTRAINT "ServiceFailure_pkey" PRIMARY KEY ("service")
);

-- Closed to Supabase's Data API, like every other table: Prisma connects as the owner.
ALTER TABLE "ServiceFailure" ENABLE ROW LEVEL SECURITY;
