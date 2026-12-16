-- CreateTable
CREATE TABLE "KnitStashYarn" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT,
    "batch" TEXT,
    "skeins" INTEGER NOT NULL DEFAULT 1,
    "gramsPerSkein" INTEGER,
    "metersPerSkein" INTEGER,
    "pricePerSkein" INTEGER,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KnitStashYarn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KnitStepNote" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "step" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KnitStepNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KnitAbbreviation" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "short" TEXT NOT NULL,
    "meaning" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KnitAbbreviation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "KnitStashYarn_ownerId_idx" ON "KnitStashYarn"("ownerId");

-- CreateIndex
CREATE INDEX "KnitStepNote_ownerId_idx" ON "KnitStepNote"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "KnitStepNote_projectId_step_key" ON "KnitStepNote"("projectId", "step");

-- CreateIndex
CREATE UNIQUE INDEX "KnitAbbreviation_ownerId_short_key" ON "KnitAbbreviation"("ownerId", "short");

-- AddForeignKey
ALTER TABLE "KnitStashYarn" ADD CONSTRAINT "KnitStashYarn_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnitStepNote" ADD CONSTRAINT "KnitStepNote_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnitStepNote" ADD CONSTRAINT "KnitStepNote_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "KnitProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnitAbbreviation" ADD CONSTRAINT "KnitAbbreviation_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


ALTER TABLE "KnitStashYarn" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "KnitStepNote" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "KnitAbbreviation" ENABLE ROW LEVEL SECURITY;
