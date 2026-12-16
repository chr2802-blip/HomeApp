import type { HomeLanguage, KnitCost, KnitCounter, KnitNeedle, KnitProject, KnitStashYarn, KnitYarn } from "@prisma/client";
import { Chip } from "@/components/pantry-row";
import { Input, Label, Textarea } from "@/components/ui";
import { PhotoField } from "@/components/photo-field";
import { YarnLabelScan } from "@/components/yarn-label-scan";
import { sayIn } from "@/lib/copy/say";
import { KNIT, KNIT_STASH, NEEDLE_KIND } from "@/lib/copy/knitting";
import { NEEDLE_KINDS, oreForInput } from "@/lib/knitting";

type Project = Pick<
  KnitProject,
  "id" | "name" | "patternUrl" | "startedOn" | "finishedOn" | "notes" | "photoId"
>;

/**
 * The fields of a knitting project, for the sheet that creates one and the one behind its
 * three dots alike. Takes the language as a prop: it is drawn from the server page and
 * from inside `ItemMenu` both.
 */
export function KnitProjectFields({ project, language, idPrefix }: { project?: Project; language: HomeLanguage; idPrefix: string }) {
  const say = sayIn(language);
  return (
    <>
      <div className="space-y-1">
        <Label htmlFor={`${idPrefix}-name`}>{say(KNIT.name)}</Label>
        <Input
          id={`${idPrefix}-name`}
          name="name"
          required
          defaultValue={project?.name ?? ""}
          placeholder={say(KNIT.namePlaceholder)}
          autoFocus={!project}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`${idPrefix}-pattern`}>{say(KNIT.patternUrl)}</Label>
        <Input
          id={`${idPrefix}-pattern`}
          name="patternUrl"
          type="url"
          inputMode="url"
          defaultValue={project?.patternUrl ?? ""}
          placeholder="https://"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label htmlFor={`${idPrefix}-started`}>{say(KNIT.startedOn)}</Label>
          <Input id={`${idPrefix}-started`} name="startedOn" type="date" defaultValue={project?.startedOn ?? ""} />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${idPrefix}-finished`}>{say(KNIT.finishedOn)}</Label>
          <Input id={`${idPrefix}-finished`} name="finishedOn" type="date" defaultValue={project?.finishedOn ?? ""} />
        </div>
        <p className="col-span-2 -mt-1 text-xs text-slate-500">{say(KNIT.daysHint)}</p>
      </div>
      <PhotoField defaultPhotoId={project?.photoId ?? null} hint={say(KNIT.photoHint)} />
      <div className="space-y-1">
        <Label htmlFor={`${idPrefix}-notes`}>{say(KNIT.notes)}</Label>
        <Textarea id={`${idPrefix}-notes`} name="notes" rows={3} defaultValue={project?.notes ?? ""} />
      </div>
    </>
  );
}

type Cost = Pick<KnitCost, "id" | "name" | "amount">;

/** One other cost's fields: what was bought, and what it cost. */
export function KnitCostFields({ cost, language, idPrefix }: { cost?: Cost; language: HomeLanguage; idPrefix: string }) {
  const say = sayIn(language);
  return (
    <>
      <div className="space-y-1">
        <Label htmlFor={`${idPrefix}-name`}>{say(KNIT.costName)}</Label>
        <Input
          id={`${idPrefix}-name`}
          name="name"
          required
          defaultValue={cost?.name ?? ""}
          placeholder={say(KNIT.costNamePlaceholder)}
          autoFocus={!cost}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`${idPrefix}-amount`}>{say(KNIT.costAmount)}</Label>
        <Input
          id={`${idPrefix}-amount`}
          name="amount"
          inputMode="decimal"
          required
          defaultValue={oreForInput(cost?.amount ?? null, language)}
        />
      </div>
    </>
  );
}

type Yarn = Pick<KnitYarn, "id" | "name" | "color" | "batch" | "skeins" | "pricePerSkein">;

/** One yarn line's fields: what it is, its colour and lot, how many and what one cost. */
export function KnitYarnFields({ yarn, language, idPrefix }: { yarn?: Yarn; language: HomeLanguage; idPrefix: string }) {
  const say = sayIn(language);
  return (
    <>
      <YarnLabelScan />
      <div className="space-y-1">
        <Label htmlFor={`${idPrefix}-yarn`}>{say(KNIT.yarnName)}</Label>
        <Input
          id={`${idPrefix}-yarn`}
          name="name"
          required
          defaultValue={yarn?.name ?? ""}
          placeholder={say(KNIT.yarnNamePlaceholder)}
          autoFocus={!yarn}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label htmlFor={`${idPrefix}-color`}>{say(KNIT.color)}</Label>
          <Input id={`${idPrefix}-color`} name="color" defaultValue={yarn?.color ?? ""} placeholder={say(KNIT.colorPlaceholder)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${idPrefix}-batch`}>{say(KNIT.batch)}</Label>
          <Input id={`${idPrefix}-batch`} name="batch" defaultValue={yarn?.batch ?? ""} placeholder={say(KNIT.batchPlaceholder)} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label htmlFor={`${idPrefix}-skeins`}>{say(KNIT.skeins)}</Label>
          <Input
            id={`${idPrefix}-skeins`}
            name="skeins"
            inputMode="numeric"
            defaultValue={yarn?.skeins ?? 1}
            required
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${idPrefix}-price`}>{say(KNIT.pricePerSkein)}</Label>
          <Input
            id={`${idPrefix}-price`}
            name="pricePerSkein"
            inputMode="decimal"
            defaultValue={oreForInput(yarn?.pricePerSkein ?? null, language)}
            placeholder="42,50"
          />
        </div>
      </div>
    </>
  );
}

type Counter = Pick<KnitCounter, "id" | "name" | "target">;

/** A counter's fields: what it counts and, if anything, what it counts to. */
export function KnitCounterFields({ counter, language, idPrefix }: { counter?: Counter; language: HomeLanguage; idPrefix: string }) {
  const say = sayIn(language);
  return (
    <>
      <div className="space-y-1">
        <Label htmlFor={`${idPrefix}-counter`}>{say(KNIT.counterName)}</Label>
        <Input
          id={`${idPrefix}-counter`}
          name="name"
          required
          defaultValue={counter?.name ?? ""}
          placeholder={say(KNIT.counterNamePlaceholder)}
          autoFocus={!counter}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`${idPrefix}-target`}>{say(KNIT.target)}</Label>
        <Input
          id={`${idPrefix}-target`}
          name="target"
          inputMode="numeric"
          defaultValue={counter?.target ?? ""}
          placeholder={say(KNIT.targetPlaceholder)}
        />
      </div>
    </>
  );
}

type Needle = Pick<KnitNeedle, "id" | "size" | "kind" | "lengthCm">;

/** A needle's fields: its size, its kind, and a length where it has one. */
export function KnitNeedleFields({ needle, language, idPrefix }: { needle?: Needle; language: HomeLanguage; idPrefix: string }) {
  const say = sayIn(language);
  const size = needle ? String(needle.size / 100) : "";
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label htmlFor={`${idPrefix}-size`}>{say(KNIT.needleSize)}</Label>
          <Input
            id={`${idPrefix}-size`}
            name="size"
            inputMode="decimal"
            required
            defaultValue={language === "DA" ? size.replace(".", ",") : size}
            placeholder={language === "DA" ? "3,5" : "3.5"}
            autoFocus={!needle}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${idPrefix}-length`}>{say(KNIT.needleLength)}</Label>
          <Input id={`${idPrefix}-length`} name="lengthCm" inputMode="numeric" defaultValue={needle?.lengthCm ?? ""} placeholder="80" />
        </div>
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-slate-700">{say(KNIT.needleKind)}</legend>
        <div className="flex flex-wrap gap-2">
          {NEEDLE_KINDS.map((kind) => (
            <Chip key={kind} name="kind" value={kind} defaultChecked={(needle?.kind ?? "CIRCULAR") === kind}>
              {say(NEEDLE_KIND[kind])}
            </Chip>
          ))}
        </div>
      </fieldset>
    </>
  );
}

type StashYarn = Pick<
  KnitStashYarn,
  "name" | "color" | "batch" | "skeins" | "restGrams" | "gramsPerSkein" | "metersPerSkein" | "pricePerSkein" | "notes"
>;

/**
 * A yarn kept at home: what it is, its colour and lot, how many skeins are left, and what
 * the band says a skein weighs and measures — the two numbers "what can I knit" compares
 * a pattern's grams and metres with. Opens with "Scan the band", which fills these fields.
 */
export function KnitStashFields({ yarn, language, idPrefix }: { yarn?: StashYarn; language: HomeLanguage; idPrefix: string }) {
  const say = sayIn(language);
  return (
    <>
      <YarnLabelScan />
      <div className="space-y-1">
        <Label htmlFor={`${idPrefix}-yarn`}>{say(KNIT.yarnName)}</Label>
        <Input id={`${idPrefix}-yarn`} name="name" required defaultValue={yarn?.name ?? ""} placeholder={say(KNIT.yarnNamePlaceholder)} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label htmlFor={`${idPrefix}-color`}>{say(KNIT.color)}</Label>
          <Input id={`${idPrefix}-color`} name="color" defaultValue={yarn?.color ?? ""} placeholder={say(KNIT.colorPlaceholder)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${idPrefix}-batch`}>{say(KNIT.batch)}</Label>
          <Input id={`${idPrefix}-batch`} name="batch" defaultValue={yarn?.batch ?? ""} placeholder={say(KNIT.batchPlaceholder)} />
        </div>
      </div>
      <div>
        <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label htmlFor={`${idPrefix}-skeins`}>{say(KNIT_STASH.skeinsLeft)}</Label>
          <Input id={`${idPrefix}-skeins`} name="skeins" inputMode="numeric" defaultValue={yarn?.skeins ?? 1} required />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${idPrefix}-rest`}>{say(KNIT_STASH.restGrams)}</Label>
          <Input id={`${idPrefix}-rest`} name="restGrams" inputMode="numeric" defaultValue={yarn?.restGrams ?? ""} placeholder="23" />
        </div>
        </div>
        <p className="mt-1 text-xs text-slate-500">{say(KNIT_STASH.restHint)}</p>
      </div>
      <div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label htmlFor={`${idPrefix}-grams`}>{say(KNIT_STASH.gramsPerSkein)}</Label>
            <Input id={`${idPrefix}-grams`} name="gramsPerSkein" inputMode="numeric" defaultValue={yarn?.gramsPerSkein ?? ""} placeholder="50" />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${idPrefix}-meters`}>{say(KNIT_STASH.metersPerSkein)}</Label>
            <Input id={`${idPrefix}-meters`} name="metersPerSkein" inputMode="numeric" defaultValue={yarn?.metersPerSkein ?? ""} placeholder="175" />
          </div>
        </div>
        <p className="mt-1 text-xs text-slate-500">{say(KNIT_STASH.bandHint)}</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label htmlFor={`${idPrefix}-price`}>{say(KNIT.pricePerSkein)}</Label>
          <Input
            id={`${idPrefix}-price`}
            name="pricePerSkein"
            inputMode="decimal"
            defaultValue={oreForInput(yarn?.pricePerSkein ?? null, language)}
            placeholder="42,50"
          />
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor={`${idPrefix}-notes`}>{say(KNIT.notes)}</Label>
        <Textarea id={`${idPrefix}-notes`} name="notes" rows={2} defaultValue={yarn?.notes ?? ""} />
      </div>
    </>
  );
}
