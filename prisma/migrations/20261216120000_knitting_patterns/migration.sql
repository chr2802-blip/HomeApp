-- AlterTable
ALTER TABLE "KnitProject" ADD COLUMN     "markPage" INTEGER,
ADD COLUMN     "markY" DOUBLE PRECISION,
ADD COLUMN     "patternId" TEXT;

-- CreateTable
CREATE TABLE "KnitPattern" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "partCount" INTEGER NOT NULL,
    "complete" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KnitPattern_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KnitPatternPart" (
    "patternId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "index" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,

    CONSTRAINT "KnitPatternPart_pkey" PRIMARY KEY ("patternId","index")
);

-- CreateTable
CREATE TABLE "KnitPatternYarn" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "patternId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "amount" TEXT,
    "position" INTEGER NOT NULL,

    CONSTRAINT "KnitPatternYarn_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "KnitPattern_ownerId_idx" ON "KnitPattern"("ownerId");

-- CreateIndex
CREATE INDEX "KnitPatternPart_ownerId_idx" ON "KnitPatternPart"("ownerId");

-- CreateIndex
CREATE INDEX "KnitPatternYarn_ownerId_idx" ON "KnitPatternYarn"("ownerId");

-- CreateIndex
CREATE INDEX "KnitPatternYarn_patternId_idx" ON "KnitPatternYarn"("patternId");

-- AddForeignKey
ALTER TABLE "KnitProject" ADD CONSTRAINT "KnitProject_patternId_fkey" FOREIGN KEY ("patternId") REFERENCES "KnitPattern"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnitPattern" ADD CONSTRAINT "KnitPattern_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnitPatternPart" ADD CONSTRAINT "KnitPatternPart_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnitPatternPart" ADD CONSTRAINT "KnitPatternPart_patternId_fkey" FOREIGN KEY ("patternId") REFERENCES "KnitPattern"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnitPatternYarn" ADD CONSTRAINT "KnitPatternYarn_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnitPatternYarn" ADD CONSTRAINT "KnitPatternYarn_patternId_fkey" FOREIGN KEY ("patternId") REFERENCES "KnitPattern"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Closed to the Data API, like every table (see CLAUDE.md).
ALTER TABLE "KnitPattern" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "KnitPatternPart" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "KnitPatternYarn" ENABLE ROW LEVEL SECURITY;
