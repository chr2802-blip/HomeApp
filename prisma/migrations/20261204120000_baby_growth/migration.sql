-- CreateEnum
CREATE TYPE "BabySex" AS ENUM ('BOY', 'GIRL');

-- AlterTable
ALTER TABLE "Baby" ADD COLUMN     "sex" "BabySex";

-- CreateTable
CREATE TABLE "BabyGrowth" (
    "id" TEXT NOT NULL,
    "homeId" TEXT NOT NULL,
    "babyId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "weightGrams" INTEGER,
    "lengthMm" INTEGER,
    "headMm" INTEGER,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BabyGrowth_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BabyGrowth_babyId_date_idx" ON "BabyGrowth"("babyId", "date");

-- CreateIndex
CREATE INDEX "BabyGrowth_homeId_idx" ON "BabyGrowth"("homeId");

-- CreateIndex
CREATE INDEX "BabyGrowth_createdById_idx" ON "BabyGrowth"("createdById");

-- AddForeignKey
ALTER TABLE "BabyGrowth" ADD CONSTRAINT "BabyGrowth_homeId_fkey" FOREIGN KEY ("homeId") REFERENCES "Home"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BabyGrowth" ADD CONSTRAINT "BabyGrowth_babyId_fkey" FOREIGN KEY ("babyId") REFERENCES "Baby"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BabyGrowth" ADD CONSTRAINT "BabyGrowth_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Closed to Supabase's Data API, like every table (see CLAUDE.md).
ALTER TABLE "BabyGrowth" ENABLE ROW LEVEL SECURITY;
