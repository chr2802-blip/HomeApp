-- Favourite lists are gone: the dashboard shows the household's most used lists instead,
-- ranked by how many of a list's rows were touched lately (`ListItem.updatedAt`).
ALTER TABLE "ListFavorite" DROP CONSTRAINT "ListFavorite_listId_fkey";
ALTER TABLE "ListFavorite" DROP CONSTRAINT "ListFavorite_userId_fkey";
DROP TABLE "ListFavorite";

-- Every existing row counts as touched today, so for the first month the ranking leans
-- on how many rows a list has; real use takes over as the month runs out.
ALTER TABLE "ListItem" ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
