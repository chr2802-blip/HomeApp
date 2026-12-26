"use client";

import { useState } from "react";
import { shareRecipes } from "@/app/actions/recipe-sharing";
import { DialogForm } from "@/components/form-dialog";
import { HomeDot } from "@/components/home-dot";
import { useLanguage } from "@/components/language-provider";
import { Modal } from "@/components/modal";
import { useSnackbar } from "@/components/snackbar";
import { sayIn } from "@/lib/copy/say";
import { RECIPES } from "@/lib/copy/recipes";
import { RECIPE_IDS_FIELD, SHARE_HOMES_FIELD, SHARED_BEFORE_FIELD } from "@/lib/recipes";
import type { ShareTarget } from "@/lib/recipe-sharing";

/** A recipe this home may share, and the homes that already have it. */
export type Shareable = { id: string; sharedWith: string[] };

/**
 * Which homes the chosen recipes are shared with — one recipe from its three dots, or many
 * from the selection bar.
 *
 * A home is ticked when it already has every one of them, so unticking it is how sharing
 * stops. One that has only some is unticked and says how many: left alone it keeps those,
 * ticked it gets the rest.
 *
 * Mounted per opening by its callers (a `key`), so the ticks start from what is stored.
 */
export function RecipeShareSheet({
  recipes,
  homes,
  notOurs = 0,
  open,
  onClose,
  onDone,
}: {
  recipes: Shareable[];
  homes: ShareTarget[];
  /** How many of what was chosen belong to another home, and so are not shared on. */
  notOurs?: number;
  open: boolean;
  onClose: () => void;
  onDone?: () => void;
}) {
  const say = sayIn(useLanguage());
  const notify = useSnackbar();

  const has = (homeId: string) => recipes.filter((recipe) => recipe.sharedWith.includes(homeId)).length;
  const [before] = useState(() =>
    homes.filter((home) => recipes.length > 0 && has(home.id) === recipes.length).map((home) => home.id),
  );
  const [ticked, setTicked] = useState(() => new Set(before));
  const all = ticked.size === homes.length;

  function toggle(id: string) {
    setTicked((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  return (
    <Modal open={open} onClose={onClose} title={say(RECIPES.shareTitle, { count: recipes.length })}>
      <DialogForm
        action={async (previous, formData) => {
          const result = await shareRecipes(previous, formData);
          if (result?.ok && result.note) notify(result.note);
          return result;
        }}
        submitLabel={say(RECIPES.shareSave)}
        onDone={() => {
          onClose();
          onDone?.();
        }}
        onCancel={onClose}
      >
        {recipes.map((recipe) => (
          <input key={recipe.id} type="hidden" name={RECIPE_IDS_FIELD} value={recipe.id} />
        ))}
        {before.map((id) => (
          <input key={id} type="hidden" name={SHARED_BEFORE_FIELD} value={id} />
        ))}
        <p className="text-sm text-slate-600">{say(RECIPES.shareHint)}</p>
        {notOurs > 0 && (
          <p className="text-sm text-slate-600">{say(RECIPES.shareNotOurs, { count: notOurs })}</p>
        )}
        {homes.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-300 p-3 text-sm text-slate-500">
            {say(RECIPES.shareNoHomes)}
          </p>
        ) : (
          <fieldset aria-label={say(RECIPES.shareHomes)}>
            <div className="mb-1 flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-slate-700">{say(RECIPES.shareHomes)}</span>
              {homes.length > 1 && (
                <button
                  type="button"
                  onClick={() => setTicked(new Set(all ? [] : homes.map((home) => home.id)))}
                  className="press-text tap-inline text-sm font-medium text-slate-900 underline"
                >
                  {say(all ? RECIPES.shareNone : RECIPES.shareAll)}
                </button>
              )}
            </div>
            <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
              {homes.map((home) => {
                const some = has(home.id);
                return (
                  <label key={home.id} className="press-card flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2.5">
                    <HomeDot theme={home.theme} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-slate-900">{home.name}</span>
                      {some > 0 && some < recipes.length && (
                        <span className="block text-xs text-slate-500">
                          {say(RECIPES.shareSome, { some, total: recipes.length })}
                        </span>
                      )}
                    </span>
                    <input
                      type="checkbox"
                      name={SHARE_HOMES_FIELD}
                      value={home.id}
                      checked={ticked.has(home.id)}
                      onChange={() => toggle(home.id)}
                      className="h-5 w-5 accent-[var(--accent)]"
                    />
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}
      </DialogForm>
    </Modal>
  );
}
