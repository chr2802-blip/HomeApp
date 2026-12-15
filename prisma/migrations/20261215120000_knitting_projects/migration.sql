-- CreateEnum
CREATE TYPE "NeedleKind" AS ENUM ('CIRCULAR', 'DPN', 'STRAIGHT', 'INTERCHANGEABLE');

-- CreateTable
CREATE TABLE "KnitProject" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "patternUrl" TEXT,
    "startedOn" TEXT,
    "finishedOn" TEXT,
    "otherCost" INTEGER,
    "notes" TEXT,
    "photoId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KnitProject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KnitYarn" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT,
    "batch" TEXT,
    "skeins" INTEGER NOT NULL DEFAULT 1,
    "pricePerSkein" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KnitYarn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KnitCounter" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "target" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KnitCounter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KnitCountLog" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "counterId" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KnitCountLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KnitNeedle" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "kind" "NeedleKind" NOT NULL,
    "lengthCm" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KnitNeedle_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "KnitProject_ownerId_idx" ON "KnitProject"("ownerId");

-- CreateIndex
CREATE INDEX "KnitYarn_ownerId_idx" ON "KnitYarn"("ownerId");

-- CreateIndex
CREATE INDEX "KnitYarn_projectId_idx" ON "KnitYarn"("projectId");

-- CreateIndex
CREATE INDEX "KnitCounter_ownerId_idx" ON "KnitCounter"("ownerId");

-- CreateIndex
CREATE INDEX "KnitCounter_projectId_idx" ON "KnitCounter"("projectId");

-- CreateIndex
CREATE INDEX "KnitCountLog_ownerId_idx" ON "KnitCountLog"("ownerId");

-- CreateIndex
CREATE INDEX "KnitCountLog_counterId_at_idx" ON "KnitCountLog"("counterId", "at");

-- CreateIndex
CREATE INDEX "KnitNeedle_ownerId_idx" ON "KnitNeedle"("ownerId");

-- CreateIndex
CREATE INDEX "KnitNeedle_projectId_idx" ON "KnitNeedle"("projectId");

-- AddForeignKey
ALTER TABLE "KnitProject" ADD CONSTRAINT "KnitProject_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnitProject" ADD CONSTRAINT "KnitProject_photoId_fkey" FOREIGN KEY ("photoId") REFERENCES "Photo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnitYarn" ADD CONSTRAINT "KnitYarn_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnitYarn" ADD CONSTRAINT "KnitYarn_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "KnitProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnitCounter" ADD CONSTRAINT "KnitCounter_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnitCounter" ADD CONSTRAINT "KnitCounter_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "KnitProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnitCountLog" ADD CONSTRAINT "KnitCountLog_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnitCountLog" ADD CONSTRAINT "KnitCountLog_counterId_fkey" FOREIGN KEY ("counterId") REFERENCES "KnitCounter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnitNeedle" ADD CONSTRAINT "KnitNeedle_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnitNeedle" ADD CONSTRAINT "KnitNeedle_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "KnitProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Closed to Supabase's Data API, like every table: Prisma alone reads these.
ALTER TABLE "KnitProject" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "KnitYarn" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "KnitCounter" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "KnitCountLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "KnitNeedle" ENABLE ROW LEVEL SECURITY;
