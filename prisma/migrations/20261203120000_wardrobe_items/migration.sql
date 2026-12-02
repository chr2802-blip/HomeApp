-- CreateEnum
CREATE TYPE "WardrobeKind" AS ENUM ('TOP', 'KNIT', 'BOTTOM', 'DRESS', 'OUTERWEAR', 'SHOES', 'BAG', 'ACCESSORY');

-- CreateEnum
CREATE TYPE "WardrobeSeason" AS ENUM ('ALL_YEAR', 'SUMMER', 'WINTER');

-- CreateEnum
CREATE TYPE "WardrobeOccasion" AS ENUM ('WORK', 'LEISURE', 'BOTH');

-- CreateTable
CREATE TABLE "WardrobeItem" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "WardrobeKind" NOT NULL,
    "season" "WardrobeSeason" NOT NULL DEFAULT 'ALL_YEAR',
    "occasion" "WardrobeOccasion" NOT NULL DEFAULT 'BOTH',
    "price" INTEGER,
    "boughtOn" TEXT,
    "sourceUrl" TEXT,
    "photoId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WardrobeItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WardrobeItem_ownerId_kind_idx" ON "WardrobeItem"("ownerId", "kind");

-- AddForeignKey
ALTER TABLE "WardrobeItem" ADD CONSTRAINT "WardrobeItem_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WardrobeItem" ADD CONSTRAINT "WardrobeItem_photoId_fkey" FOREIGN KEY ("photoId") REFERENCES "Photo"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Closed to Supabase's Data API, like every table.
ALTER TABLE "WardrobeItem" ENABLE ROW LEVEL SECURITY;
