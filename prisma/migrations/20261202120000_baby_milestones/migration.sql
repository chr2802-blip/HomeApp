-- AlterTable
ALTER TABLE "Baby" ADD COLUMN     "bornOn" TEXT;

-- CreateTable
CREATE TABLE "BabyMilestone" (
    "id" TEXT NOT NULL,
    "homeId" TEXT NOT NULL,
    "babyId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "note" TEXT,
    "emoji" TEXT,
    "photoId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BabyMilestone_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BabyMilestone_babyId_date_idx" ON "BabyMilestone"("babyId", "date");

-- CreateIndex
CREATE INDEX "BabyMilestone_homeId_date_idx" ON "BabyMilestone"("homeId", "date");

-- CreateIndex
CREATE INDEX "BabyMilestone_photoId_idx" ON "BabyMilestone"("photoId");

-- CreateIndex
CREATE INDEX "BabyMilestone_createdById_idx" ON "BabyMilestone"("createdById");

-- AddForeignKey
ALTER TABLE "BabyMilestone" ADD CONSTRAINT "BabyMilestone_homeId_fkey" FOREIGN KEY ("homeId") REFERENCES "Home"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BabyMilestone" ADD CONSTRAINT "BabyMilestone_babyId_fkey" FOREIGN KEY ("babyId") REFERENCES "Baby"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BabyMilestone" ADD CONSTRAINT "BabyMilestone_photoId_fkey" FOREIGN KEY ("photoId") REFERENCES "Photo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BabyMilestone" ADD CONSTRAINT "BabyMilestone_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Closed to Supabase's Data API, like every table (see CLAUDE.md).
ALTER TABLE "BabyMilestone" ENABLE ROW LEVEL SECURITY;
