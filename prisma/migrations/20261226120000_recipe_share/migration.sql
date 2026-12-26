-- CreateTable
CREATE TABLE "RecipeShare" (
    "recipeId" TEXT NOT NULL,
    "homeId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecipeShare_pkey" PRIMARY KEY ("recipeId","homeId")
);

-- CreateIndex
CREATE INDEX "RecipeShare_homeId_idx" ON "RecipeShare"("homeId");

-- AddForeignKey
ALTER TABLE "RecipeShare" ADD CONSTRAINT "RecipeShare_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "Recipe"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecipeShare" ADD CONSTRAINT "RecipeShare_homeId_fkey" FOREIGN KEY ("homeId") REFERENCES "Home"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Supabase serves "public" to anybody with the publishable key; Prisma connects as the owner.
ALTER TABLE "RecipeShare" ENABLE ROW LEVEL SECURITY;
