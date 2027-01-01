"use server";

import { requireHomeUser } from "@/lib/auth";
import { takeAttempt } from "@/lib/rate-limit";
import { fetchRecipeFromUrl, type ImportOutcome } from "@/lib/recipe-import";
import { sayIn } from "@/lib/copy/say";
import { RECIPES } from "@/lib/copy/recipes";
import type { HomeLanguage } from "@prisma/client";

/**
 * An import costs this app an outbound fetch and a model call, and both of those are spent
 * on somebody else's say-so: the link is whatever was pasted, and the reading is billed.
 * So it is limited — eight in a quarter of an hour, per person, which no cook filing away recipes will ever notice and which
 * bounds what a stolen session can run up.
 *
 * Every import counts, successful or not, because it is the spending that is being limited and not the mistakes.
 */
async function overLimit(userId: string, language: HomeLanguage) {
  const limit = await takeAttempt("import", userId);
  if (limit.allowed) return null;
  return {
    ok: false as const,
    error: sayIn(language)(RECIPES.rateLimited, { minutes: limit.retryAfterMinutes }),
  };
}

/**
 * "Import from a link" on the new-recipe form. Its result carries the fetched fields
 * rather than the plain ok/fail of `ActionResult` — there is something to hand back
 * beyond whether it worked, the same reason `readPhotoChoice` has its own result type
 * instead of reusing that one.
 */
export async function importRecipeFromUrl(
  _prev: ImportOutcome | undefined,
  formData: FormData,
): Promise<ImportOutcome> {
  const user = await requireHomeUser();

  const url = String(formData.get("importUrl") ?? "").trim();
  if (!url) return { ok: false, error: sayIn(user.homeLanguage)(RECIPES.pasteLinkFirst) };

  const limited = await overLimit(user.id, user.homeLanguage);
  if (limited) return limited;

  return fetchRecipeFromUrl(url, user.homeId, user.homeLanguage);
}
