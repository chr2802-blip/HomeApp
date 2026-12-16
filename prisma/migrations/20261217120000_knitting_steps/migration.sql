-- AlterTable
ALTER TABLE "KnitCounter" ADD COLUMN     "step" INTEGER;

-- AlterTable
ALTER TABLE "KnitPattern" ADD COLUMN     "reading" JSONB;

-- AlterTable
ALTER TABLE "KnitProject" ADD COLUMN     "size" INTEGER,
ADD COLUMN     "step" INTEGER;

