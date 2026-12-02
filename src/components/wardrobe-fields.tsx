import type { HomeLanguage, WardrobeItem } from "@prisma/client";
import { Input, Label } from "@/components/ui";
import { Chip } from "@/components/pantry-row";
import { PhotoField } from "@/components/photo-field";
import { sayIn } from "@/lib/copy/say";
import { WARDROBE, WARDROBE_KIND, WARDROBE_OCCASION, WARDROBE_SEASON } from "@/lib/copy/wardrobe";
import { WARDROBE_KINDS, WARDROBE_OCCASIONS, WARDROBE_SEASONS } from "@/lib/wardrobe";

type Piece = Pick<WardrobeItem, "id" | "name" | "kind" | "season" | "occasion" | "price" | "boughtOn" | "photoId">;

/**
 * The fields of a piece of clothing, for the sheet that adds one and the one behind its
 * three dots alike — so the two cannot come to ask different things. Takes the language
 * as a prop: it is drawn from the server page and from inside `ItemMenu` both.
 */
export function WardrobeFields({ piece, language, idPrefix }: { piece?: Piece; language: HomeLanguage; idPrefix: string }) {
  const say = sayIn(language);
  return (
    <>
      <div className="space-y-1">
        <Label htmlFor={`${idPrefix}-name`}>{say(WARDROBE.name)}</Label>
        <Input
          id={`${idPrefix}-name`}
          name="name"
          required
          defaultValue={piece?.name ?? ""}
          placeholder={say(WARDROBE.namePlaceholder)}
          autoFocus={!piece}
        />
      </div>
      <PhotoField defaultPhotoId={piece?.photoId ?? null} hint={say(WARDROBE.photoHint)} />
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-slate-700">{say(WARDROBE.kind)}</legend>
        <div className="flex flex-wrap gap-2">
          {WARDROBE_KINDS.map((kind) => (
            <Chip key={kind} name="kind" value={kind} defaultChecked={(piece?.kind ?? "TOP") === kind}>
              {say(WARDROBE_KIND[kind])}
            </Chip>
          ))}
        </div>
      </fieldset>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-slate-700">{say(WARDROBE.season)}</legend>
        <div className="flex flex-wrap gap-2">
          {WARDROBE_SEASONS.map((season) => (
            <Chip key={season} name="season" value={season} defaultChecked={(piece?.season ?? "ALL_YEAR") === season}>
              {say(WARDROBE_SEASON[season])}
            </Chip>
          ))}
        </div>
      </fieldset>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-slate-700">{say(WARDROBE.occasion)}</legend>
        <div className="flex flex-wrap gap-2">
          {WARDROBE_OCCASIONS.map((occasion) => (
            <Chip key={occasion} name="occasion" value={occasion} defaultChecked={(piece?.occasion ?? "BOTH") === occasion}>
              {say(WARDROBE_OCCASION[occasion])}
            </Chip>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label htmlFor={`${idPrefix}-price`}>{say(WARDROBE.price)}</Label>
          <Input
            id={`${idPrefix}-price`}
            name="price"
            inputMode="decimal"
            defaultValue={piece?.price ?? ""}
            placeholder="499"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${idPrefix}-bought`}>{say(WARDROBE.boughtOn)}</Label>
          <Input id={`${idPrefix}-bought`} name="boughtOn" type="date" defaultValue={piece?.boughtOn ?? ""} />
        </div>
      </div>
    </>
  );
}
