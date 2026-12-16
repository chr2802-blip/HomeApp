-- CreateTable
CREATE TABLE "KnitCost" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KnitCost_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "KnitCost_ownerId_idx" ON "KnitCost"("ownerId");

-- CreateIndex
CREATE INDEX "KnitCost_projectId_idx" ON "KnitCost"("projectId");

-- AddForeignKey
ALTER TABLE "KnitCost" ADD CONSTRAINT "KnitCost_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnitCost" ADD CONSTRAINT "KnitCost_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "KnitProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A project's one "other costs" sum becomes one line of its own, named in the language of
-- the home its owner had open, before the column goes.
INSERT INTO "KnitCost" ("id", "ownerId", "projectId", "name", "amount", "createdAt")
SELECT gen_random_uuid()::text, p."ownerId", p."id",
       CASE WHEN h."language" = 'EN' THEN 'Other' ELSE 'Andet' END,
       p."otherCost", p."createdAt"
FROM "KnitProject" p
JOIN "User" u ON u."id" = p."ownerId"
LEFT JOIN "Home" h ON h."id" = u."activeHomeId"
WHERE p."otherCost" IS NOT NULL AND p."otherCost" > 0;

-- AlterTable
ALTER TABLE "KnitProject" DROP COLUMN "otherCost";

ALTER TABLE "KnitCost" ENABLE ROW LEVEL SECURITY;
