/**
 * The demo household (`npm run db:demo`, through `demo-seed.ts`) — a household worth looking at, in the dev database, in one command.
 *
 * Every UI session used to write this by hand before its first screenshot, and most got
 * something wrong on the way (`List.name` is `title`, there is no green theme, the
 * pasta shelf is `DRY_GOODS`, a user's homes are `memberships`). Twelve session notes in
 * `docs/sessions/` name it as their largest cost. `npm run screenshot` is the other half.
 *
 * What it makes, each time from scratch (it deletes its own homes and people first, and
 * touches nothing else):
 *
 * - **The Flat** — English, lived in: two members, lists with ticks and a grouped
 *   shopping list, tasks overdue / due today / for somebody else / finished, a meal plan
 *   for the week, a pantry with run-out and expiring entries and one unsorted, a streak.
 * - **Sommerhuset** — the same household in Danish, because Danish is longer and is what
 *   truncates.
 * - **Empty home** — members and nothing else, for every empty state.
 *
 * Alex (an admin everywhere) and Sam (a member) are in all three; both log in with
 * `DEMO_PASSWORD`. Refuses any database that is not on this machine.
 */
import { PrismaClient, type Prisma, type HomeLanguage, type PantryCategory, type ListGrouping, type PantryMeasure, type ShopAisle, type NeedleKind } from "@prisma/client";
import bcrypt from "bcryptjs";
import { createHash } from "crypto";
import { pantryKey } from "../src/lib/pantry";
import { dayStartInstant, dueAtDaysFrom, shiftDay, todayInZone, weekStartInZone } from "../src/lib/time";
import { canSealSecrets, sealSecret } from "../src/lib/secret-box";
import { DEMO_HOMES, DEMO_PASSWORD, DEMO_PEOPLE, type DemoHomeKey } from "./demo-cast";
import { pngBytes } from "../tests/helpers/images";
import { DEMO_PATTERN_PAGES, simplePdf } from "./simple-pdf";
import { PART_BYTES, partCountFor } from "../src/lib/knit-pattern";

const DAY = 24 * 60 * 60 * 1000;

function refuseRemote(url: string | undefined) {
  if (!url) throw new Error("DATABASE_URL is not set — run `npm run setup` first.");
  const host = new URL(url).hostname;
  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(host)) {
    throw new Error(`Refusing to seed demo data into ${host}: db:demo is for a local database only.`);
  }
}

type Content = {
  categories: [string, string];
  recipes: { title: string; minutes: number; servings: number; ingredients: string[]; steps: string[] }[];
  lists: {
    title: string;
    emoji?: string;
    grouping?: ListGrouping;
    /** The list's own headings, for `grouping: "OWN"`, in the order it is walked. */
    categories?: string[];
    trackAmounts?: boolean;
    items: { text: string; amount?: number; done?: boolean; aisle?: ShopAisle; category?: string }[];
  }[];
  tasks: { title: string; days: number; interval: number | null; who: "alex" | "sam" | null; done?: boolean }[];
  pantry: { name: string; quantity: number; measure?: PantryMeasure; shelf: PantryCategory | null; expiresInDays?: number }[];
};

const CONTENT: Record<HomeLanguage, Content> = {
  EN: {
    categories: ["Weeknight", "Baking"],
    recipes: [
      {
        title: "Lasagne",
        minutes: 75,
        servings: 4,
        ingredients: ["500 g minced beef", "1 onion", "2 cloves garlic", "400 g chopped tomatoes", "12 lasagne sheets", "200 g mozzarella", "Salt", "Pepper"],
        steps: ["Chop the onion and garlic.", "Brown the beef with the onion and garlic.", "Add the tomatoes and simmer for 20 minutes.", "Layer with the sheets and mozzarella, and bake for 40 minutes at 200°C."],
      },
      {
        title: "Chicken curry",
        minutes: 35,
        servings: 4,
        ingredients: ["600 g chicken breast", "1 onion", "2 tbsp curry paste", "400 ml coconut milk", "300 g rice"],
        steps: ["Cook the rice.", "Fry the onion and curry paste.", "Add the chicken in pieces, then the coconut milk, and simmer for 15 minutes."],
      },
      {
        title: "Tomato soup",
        minutes: 30,
        servings: 2,
        ingredients: ["800 g chopped tomatoes", "1 onion", "5 dl stock", "1 dl cream"],
        steps: ["Soften the onion.", "Add the tomatoes and stock and simmer for 15 minutes.", "Blend, and stir in the cream."],
      },
      {
        title: "Banana bread",
        minutes: 70,
        servings: 8,
        ingredients: ["3 bananas", "100 g butter", "150 g sugar", "2 eggs", "250 g flour"],
        steps: ["Mash the bananas.", "Beat in the melted butter, sugar and eggs.", "Fold in the flour and bake for 55 minutes at 175°C."],
      },
    ],
    lists: [
      {
        title: "Groceries",
        grouping: "AISLE",
        trackAmounts: true,
        items: [
          { text: "Bananas", amount: 6, aisle: "PRODUCE" },
          { text: "Spinach", aisle: "PRODUCE" },
          { text: "Milk", amount: 2, aisle: "DAIRY" },
          { text: "Greek yoghurt 10%", aisle: "DAIRY" },
          { text: "Sourdough bread", aisle: "BAKERY" },
          { text: "Dishwasher tablets" },
          { text: "Coffee beans", done: true },
          { text: "Eggs", amount: 12, done: true },
          { text: "Butter", done: true },
        ],
      },
      {
        title: "Weekend at the cabin",
        emoji: "⛺",
        grouping: "OWN",
        categories: ["Hardware store", "Pharmacy", "Pack"],
        items: [
          { text: "Wood screws 4x40", category: "Hardware store" },
          { text: "Paint roller", category: "Hardware store" },
          { text: "Plasters", category: "Pharmacy" },
          { text: "Sun cream", category: "Pharmacy" },
          { text: "Sleeping bags", category: "Pack" },
          { text: "Board games", category: "Pack" },
          // The same thing under two headings: bought at the pharmacy, and packed.
          { text: "Sun cream", category: "Pack" },
          { text: "Firewood" },
          { text: "Torch", category: "Pack", done: true },
        ],
      },
      { title: "Hardware store", emoji: "🔧", items: [{ text: "Light bulbs E27" }, { text: "Wood glue" }] },
      {
        title: "Packing for the cabin",
        items: [{ text: "Sleeping bags", done: true }, { text: "Torch" }, { text: "Board games" }, { text: "Rain jackets" }],
      },
      { title: "Birthday party", items: [{ text: "Balloons" }, { text: "Candles", done: true }] },
    ],
    tasks: [
      { title: "Water the plants", days: -2, interval: 7, who: "alex" },
      { title: "Take out the recycling", days: 0, interval: 7, who: null },
      { title: "Vacuum the stairs", days: 0, interval: 14, who: "sam" },
      { title: "Change the bed linen", days: 3, interval: 14, who: null },
      // Bunched on today's weekday on purpose, so `/tasks`' "Analyse" has days to even out.
      { title: "Clean the bathroom", days: 0, interval: 7, who: "alex" },
      { title: "Dust the shelves", days: 7, interval: 7, who: "alex" },
      { title: "Wipe the fridge", days: 0, interval: 14, who: "alex" },
      { title: "Descale the kettle", days: 9, interval: 60, who: "alex" },
      { title: "Book the chimney sweep", days: 5, interval: null, who: "alex" },
      { title: "Return the library books", days: -1, interval: null, who: "sam", done: true },
    ],
    pantry: [
      { name: "Salt", quantity: 1, measure: "ENDLESS", shelf: "SPICES" },
      { name: "Black pepper", quantity: 1, measure: "ENDLESS", shelf: "SPICES" },
      { name: "Smoked paprika", quantity: 0, measure: "ENDLESS", shelf: "SPICES" },
      { name: "Olive oil", quantity: 1, measure: "ENDLESS", shelf: "OIL_VINEGAR" },
      { name: "Soy sauce", quantity: 1, measure: "ENDLESS", shelf: "SAUCES" },
      { name: "Flour", quantity: 2, measure: "PIECES", shelf: "BAKING" },
      { name: "Sugar", quantity: 1, measure: "ENDLESS", shelf: "BAKING" },
      { name: "Rice", quantity: 0, measure: "PIECES", shelf: "DRY_GOODS" },
      { name: "Pasta", quantity: 3, measure: "PIECES", shelf: "DRY_GOODS" },
      { name: "Chopped tomatoes", quantity: 4, measure: "PIECES", shelf: "TINS_JARS" },
      { name: "Butter", quantity: 1, measure: "ENDLESS", shelf: "FRIDGE", expiresInDays: 6 },
      { name: "Frozen peas", quantity: 1, measure: "PIECES", shelf: "FREEZER" },
      { name: "Toilet paper", quantity: 0, measure: "ENDLESS", shelf: "BATHROOM" },
      { name: "Washing-up liquid", quantity: 1, measure: "ENDLESS", shelf: "CLEANING" },
      { name: "Tahini", quantity: 1, measure: "ENDLESS", shelf: null },
    ],
  },
  DA: {
    categories: ["Hverdag", "Bagværk"],
    recipes: [
      {
        title: "Lasagne",
        minutes: 75,
        servings: 4,
        ingredients: ["500 g hakket oksekød", "1 løg", "2 fed hvidløg", "400 g hakkede tomater", "12 lasagneplader", "200 g mozzarella", "Salt", "Peber"],
        steps: ["Hak løg og hvidløg.", "Brun kødet med løg og hvidløg.", "Tilsæt tomaterne og lad det simre i 20 minutter.", "Læg lag med plader og mozzarella, og bag i 40 minutter ved 200°C."],
      },
      {
        title: "Kyllingekarry",
        minutes: 35,
        servings: 4,
        ingredients: ["600 g kyllingebryst", "1 løg", "2 spsk karrypasta", "400 ml kokosmælk", "300 g ris"],
        steps: ["Kog risene.", "Steg løg og karrypasta.", "Tilsæt kyllingen i stykker og derefter kokosmælken, og lad det simre i 15 minutter."],
      },
      {
        title: "Tomatsuppe",
        minutes: 30,
        servings: 2,
        ingredients: ["800 g hakkede tomater", "1 løg", "5 dl bouillon", "1 dl fløde"],
        steps: ["Svits løget.", "Tilsæt tomater og bouillon og lad det simre i 15 minutter.", "Blend, og rør fløden i."],
      },
      {
        title: "Bananbrød",
        minutes: 70,
        servings: 8,
        ingredients: ["3 bananer", "100 g smør", "150 g sukker", "2 æg", "250 g hvedemel"],
        steps: ["Mos bananerne.", "Pisk det smeltede smør, sukker og æg i.", "Vend melet i og bag i 55 minutter ved 175°C."],
      },
    ],
    lists: [
      {
        title: "Indkøb",
        grouping: "AISLE",
        trackAmounts: true,
        items: [
          { text: "Bananer", amount: 6, aisle: "PRODUCE" },
          { text: "Spinat", aisle: "PRODUCE" },
          { text: "Letmælk", amount: 2, aisle: "DAIRY" },
          { text: "Græsk yoghurt 10%", aisle: "DAIRY" },
          { text: "Surdejsbrød", aisle: "BAKERY" },
          { text: "Opvasketabletter" },
          { text: "Kaffebønner", done: true },
          { text: "Æg", amount: 12, done: true },
          { text: "Smør", done: true },
        ],
      },
      {
        title: "Weekend i sommerhuset",
        emoji: "⛺",
        grouping: "OWN",
        categories: ["Byggemarked", "Apotek", "Pakkes"],
        items: [
          { text: "Træskruer 4x40", category: "Byggemarked" },
          { text: "Malerrulle", category: "Byggemarked" },
          { text: "Plaster", category: "Apotek" },
          { text: "Solcreme", category: "Apotek" },
          { text: "Soveposer", category: "Pakkes" },
          { text: "Brætspil", category: "Pakkes" },
          // Det samme under to overskrifter: købes på apoteket, og pakkes.
          { text: "Solcreme", category: "Pakkes" },
          { text: "Brænde" },
          { text: "Lommelygte", category: "Pakkes", done: true },
        ],
      },
      { title: "Byggemarked", emoji: "🔧", items: [{ text: "Pærer E27" }, { text: "Trælim" }] },
      {
        title: "Pakkeliste til sommerhuset",
        items: [{ text: "Soveposer", done: true }, { text: "Lommelygte" }, { text: "Brætspil" }, { text: "Regnjakker" }],
      },
      { title: "Fødselsdag", items: [{ text: "Balloner" }, { text: "Lys", done: true }] },
    ],
    tasks: [
      { title: "Vand planterne", days: -2, interval: 7, who: "alex" },
      { title: "Tag genbrug ud", days: 0, interval: 7, who: null },
      { title: "Støvsug trappen", days: 0, interval: 14, who: "sam" },
      { title: "Skift sengetøj", days: 3, interval: 14, who: null },
      { title: "Gør badeværelset rent", days: 0, interval: 7, who: "alex" },
      { title: "Tør støv af på hylderne", days: 7, interval: 7, who: "alex" },
      { title: "Tør køleskabet af", days: 0, interval: 14, who: "alex" },
      { title: "Afkalk elkedlen", days: 9, interval: 60, who: "alex" },
      { title: "Bestil skorstensfejeren", days: 5, interval: null, who: "alex" },
      { title: "Aflever biblioteksbøgerne", days: -1, interval: null, who: "sam", done: true },
    ],
    pantry: [
      { name: "Salt", quantity: 1, measure: "ENDLESS", shelf: "SPICES" },
      { name: "Sort peber", quantity: 1, measure: "ENDLESS", shelf: "SPICES" },
      { name: "Røget paprika", quantity: 0, measure: "ENDLESS", shelf: "SPICES" },
      { name: "Olivenolie", quantity: 1, measure: "ENDLESS", shelf: "OIL_VINEGAR" },
      { name: "Sojasauce", quantity: 1, measure: "ENDLESS", shelf: "SAUCES" },
      { name: "Hvedemel", quantity: 2, measure: "PIECES", shelf: "BAKING" },
      { name: "Sukker", quantity: 1, measure: "ENDLESS", shelf: "BAKING" },
      { name: "Ris", quantity: 0, measure: "PIECES", shelf: "DRY_GOODS" },
      { name: "Pasta", quantity: 3, measure: "PIECES", shelf: "DRY_GOODS" },
      { name: "Hakkede tomater", quantity: 4, measure: "PIECES", shelf: "TINS_JARS" },
      { name: "Smør", quantity: 1, measure: "ENDLESS", shelf: "FRIDGE", expiresInDays: 6 },
      { name: "Frosne ærter", quantity: 1, measure: "PIECES", shelf: "FREEZER" },
      { name: "Toiletpapir", quantity: 0, measure: "ENDLESS", shelf: "BATHROOM" },
      { name: "Opvaskemiddel", quantity: 1, measure: "ENDLESS", shelf: "CLEANING" },
      { name: "Tahin", quantity: 1, measure: "ENDLESS", shelf: null },
    ],
  },
};

/**
 * Makes the demo household in the database `prisma` is connected to: deletes its own homes
 * and people, then makes them again. `npm run db:demo` runs it against the dev database;
 * `e2e/tap-targets.spec.ts` against a worker's, to measure pages with something on them.
 */
/**
 * Each demo home keeps one open invitation link, so Settings has one to list and
 * `/join/<token>` has something to open: `/join/demo-flat`, `/join/demo-da`,
 * `/join/demo-empty`. A real link's token is 32 random bytes; this one is meant to be typed.
 */
export const demoJoinToken = (key: DemoHomeKey) => `demo-${key}`;

const DEMO_WARDROBE = [
  { name: "Hvid hørskjorte", kind: "TOP", season: "SUMMER", occasion: "BOTH", price: 449, boughtOn: "2026-05-02" },
  { name: "Stribet t-shirt", kind: "TOP", season: "ALL_YEAR", occasion: "LEISURE", price: 199, boughtOn: "2025-08-14" },
  { name: "Grå merinosweater", kind: "KNIT", season: "WINTER", occasion: "WORK", price: 899, boughtOn: "2025-10-20" },
  { name: "Hjemmestrikket cardigan", kind: "KNIT", season: "ALL_YEAR", occasion: "LEISURE", price: null, boughtOn: null },
  { name: "Mørke jeans", kind: "BOTTOM", season: "ALL_YEAR", occasion: "BOTH", price: 799, boughtOn: "2025-03-09" },
  { name: "Plisseret nederdel", kind: "BOTTOM", season: "SUMMER", occasion: "WORK", price: 599, boughtOn: "2026-04-11" },
  { name: "Blomstret sommerkjole", kind: "DRESS", season: "SUMMER", occasion: "LEISURE", price: 649, boughtOn: "2026-06-01" },
  { name: "Kamel uldfrakke", kind: "OUTERWEAR", season: "WINTER", occasion: "BOTH", price: 2499, boughtOn: "2024-11-02" },
  { name: "Hvide sneakers", kind: "SHOES", season: "ALL_YEAR", occasion: "LEISURE", price: 899, boughtOn: "2026-02-18" },
  { name: "Brune loafers", kind: "SHOES", season: "ALL_YEAR", occasion: "WORK", price: 1199, boughtOn: "2025-09-05" },
  { name: "Lædertaske", kind: "BAG", season: "ALL_YEAR", occasion: "WORK", price: 1599, boughtOn: "2024-12-20" },
  { name: "Silketørklæde", kind: "ACCESSORY", season: "ALL_YEAR", occasion: "BOTH", price: 349, boughtOn: null },
] as const;

/**
 * The raglan pattern read into steps, as `readKnitPattern` would answer it — so the demo
 * shows steps, sizes and a step's count without a model call.
 */
const RAGLAN_READING = {
  v: 1,
  sizes: ["XS", "S", "M", "L", "XL"],
  steps: [
    { section: "Halskant", text: "Slå {0} m op på rundpind 3,5 mm.", values: [["96", "100", "104", "108", "112"]], count: null, what: null },
    { section: "Halskant", text: "Strik rib (1 r, 1 vr) rundt i 3 cm.", values: [], count: null, what: null },
    {
      section: "Halskant",
      text: "Skift til rundpind 4 mm og strik 1 omg ret, samtidig med at der tages 8 m ud jævnt fordelt.",
      values: [],
      count: null,
      what: null,
    },
    {
      section: "Bærestykke",
      text: "Sæt 4 mærker til raglan: 18 m (ærme), 34 m (forstykke), 18 m (ærme), 34 m (bagstykke).",
      values: [],
      count: null,
      what: null,
    },
    {
      section: "Bærestykke",
      text: "Omg 1: *Strik til 1 m før mærket, 1 omslag, 2 r, 1 omslag*, gentag fra * til * omg rundt (= 8 udtagninger).\nOmg 2: Strik ret, omslagene strikkes drejet.\nGentag omg 1-2 i alt {0} gange. Der er nu {1} m på pinden.",
      values: [
        ["22", "23", "24", "26", "27"],
        ["280", "292", "304", "324", "336"],
      ],
      count: { slot: 0 },
      what: "gange",
    },
    {
      section: "Del arbejdet",
      text: "Strik til første mærke. Sæt ærmets m på en tråd, slå 8 m op under ærmet, strik forstykket, sæt det andet ærme på en tråd, slå 8 m op, strik bagstykket.",
      values: [],
      count: null,
      what: null,
    },
    {
      section: "Krop",
      text: "Strik glatstrik rundt til arbejdet måler {0} cm fra delingen, eller til ønsket længde.",
      values: [["30", "31", "32", "33", "34"]],
      count: null,
      what: null,
    },
    { section: "Krop", text: "Skift til rundpind 3,5 mm og strik rib i 5 cm. Luk løst af i rib.", values: [], count: null, what: null },
    {
      section: "Ærmer",
      text: "Sæt ærmets m på strømpepinde 4 mm og saml 8 m op under ærmet. Strik glatstrik rundt i 4 cm.",
      values: [],
      count: null,
      what: null,
    },
    {
      section: "Ærmer",
      text: "Indtagning: 2 r sm, strik til 3 m før omg-start, ssk, 1 r. Gentag indtagningen hver 8. omg i alt 11 gange.",
      values: [],
      count: { fixed: 11 },
      what: "gange",
    },
  ],
  needles: [
    { size: 350, kind: "CIRCULAR", lengthCm: 80 },
    { size: 400, kind: "CIRCULAR", lengthCm: 80 },
    { size: 350, kind: "DPN", lengthCm: null },
  ],
  gauge: "22 m x 30 omg i glatstrik på pind 4 mm = 10 x 10 cm",
  abbreviations: [{ short: "omg-start", meaning: "omgangens begyndelse, ved markøren" }],
};

/**
 * Alex's knitting, a person's own like the wardrobe: one project on the needles with
 * yarn from two dye lots of one colour (the warning) and a counter part way to its
 * target, one planned in ten days on a needle the first is still using (the clash), and
 * one finished.
 */
async function furnishKnitting(prisma: PrismaClient, ownerId: string) {
  const today = todayInZone();
  const projects: {
    name: string;
    needles: { size: number; kind: NeedleKind; lengthCm: number | null }[];
    startedOn: string | null;
    finishedOn: string | null;
    costs: { name: string; amount: number }[];
    patternUrl: string | null;
    yarns: { name: string; color: string | null; batch: string | null; skeins: number; pricePerSkein: number | null }[];
    counters: { name: string; count: number; target: number | null; step?: number }[];
  }[] = [
    {
      name: "Raglansweater",
      needles: [
        { size: 350, kind: "CIRCULAR", lengthCm: 80 },
        { size: 400, kind: "CIRCULAR", lengthCm: 80 },
        { size: 350, kind: "DPN", lengthCm: null },
      ],
      startedOn: shiftDay(today, -23),
      finishedOn: null,
      costs: [
        { name: "Knapper", amount: 3000 },
        { name: "Opskrift", amount: 1500 },
      ],
      patternUrl: "https://example.com/raglansweater",
      yarns: [
        { name: "Isager Alpaca 2", color: "Lys grå 2s", batch: "1184", skeins: 4, pricePerSkein: 5495 },
        { name: "Isager Alpaca 2", color: "Lys grå 2s", batch: "1191", skeins: 2, pricePerSkein: 5495 },
        { name: "Isager Silk Mohair", color: "Lys grå 2s", batch: null, skeins: 3, pricePerSkein: 6995 },
      ],
      counters: [
        { name: "Trin 10: Ærmer", count: 7, target: 11, step: 9 },
        { name: "Rib", count: 0, target: null },
      ],
    },
    {
      name: "Sophie Scarf",
      needles: [{ size: 400, kind: "CIRCULAR", lengthCm: 80 }],
      startedOn: shiftDay(today, 10),
      finishedOn: shiftDay(today, 40),
      costs: [],
      patternUrl: null,
      yarns: [{ name: "Sandnes Tynn Merinoull", color: "4036 Rosa", batch: null, skeins: 2, pricePerSkein: null }],
      counters: [{ name: "Omgange", count: 0, target: null }],
    },
    {
      name: "Babyhue",
      needles: [{ size: 300, kind: "DPN", lengthCm: null }],
      startedOn: shiftDay(today, -60),
      finishedOn: shiftDay(today, -52),
      costs: [],
      patternUrl: null,
      yarns: [{ name: "Drops Baby Merino", color: "Pudder", batch: "45201", skeins: 1, pricePerSkein: 2895 }],
      counters: [{ name: "Omgange", count: 42, target: 42 }],
    },
  ];

  // The raglan's pattern as a real PDF, with the yarn it calls for and a mark on the
  // decrease line the sleeve counter is at; Sophie Scarf's sits in the library unused.
  const pdf = simplePdf(DEMO_PATTERN_PAGES);
  const pattern = await prisma.knitPattern.create({
    data: {
      ownerId,
      name: "Raglansweater",
      fileName: "raglansweater-opskrift.pdf",
      size: pdf.length,
      partCount: partCountFor(pdf.length),
      complete: true,
      reading: RAGLAN_READING,
      parts: {
        create: Array.from({ length: partCountFor(pdf.length) }, (_, index) => ({
          ownerId,
          index,
          data: pdf.slice(index * PART_BYTES, (index + 1) * PART_BYTES),
        })),
      },
      yarns: {
        create: [
          { ownerId, name: "Isager Alpaca 2", amount: "6 (7) 7 (8) 9 nøgler", position: 0 },
          { ownerId, name: "Isager Silk Mohair", amount: "3 (3) 4 (4) 5 nøgler", position: 1 },
        ],
      },
    },
  });
  const scarf = simplePdf([["# Sophie Scarf", "Slå 3 m op.", "Strik ret frem og tilbage, tag 1 m ud i hver 2. pind."]]);
  await prisma.knitPattern.create({
    data: {
      ownerId,
      name: "Sophie Scarf",
      fileName: "sophie-scarf.pdf",
      size: scarf.length,
      partCount: 1,
      complete: true,
      parts: { create: [{ ownerId, index: 0, data: scarf }] },
      yarns: { create: [{ ownerId, name: "Sandnes Tynn Merinoull", amount: "100 g", position: 0 }] },
    },
  });

  // The stash: enough grey for the raglan's two smallest sizes, a skein of pink short of
  // the scarf, a used-up bag, and a yarn no pattern names.
  await prisma.knitAbbreviation.create({
    data: { ownerId, short: "2 r sm", meaning: "strik 2 masker ret sammen (hælder mod højre)" },
  });
  await prisma.knitStashYarn.createMany({
    data: [
      { ownerId, name: "Isager Alpaca 2", color: "Lys grå 2s", batch: "1191", skeins: 7, gramsPerSkein: 50, metersPerSkein: 250, pricePerSkein: 5495 },
      { ownerId, name: "Isager Silk Mohair", color: "Lys grå 2s", batch: null, skeins: 3, gramsPerSkein: 25, metersPerSkein: 212, pricePerSkein: 6995 },
      { ownerId, name: "Sandnes Tynn Merinoull", color: "4036 Rosa", batch: "2210", skeins: 1, restGrams: 18, gramsPerSkein: 50, metersPerSkein: 175, pricePerSkein: 4900 },
      { ownerId, name: "Isager Alpaca 2", color: "Mørk blå 100", batch: null, skeins: 0, restGrams: 23, gramsPerSkein: 50, metersPerSkein: 250, pricePerSkein: 5495 },
      { ownerId, name: "Drops Baby Merino", color: "Pudder", batch: "45201", skeins: 0, gramsPerSkein: 50, metersPerSkein: 175, pricePerSkein: 2895 },
      { ownerId, name: "Hjertegarn Lima", color: "Senneps", batch: null, skeins: 4, gramsPerSkein: 50, metersPerSkein: 100, pricePerSkein: null },
    ],
  });

  for (const { yarns, counters, needles, costs, ...project } of projects) {
    const raglan = project.name === "Raglansweater";
    await prisma.knitProject.create({
      data: {
        ...project,
        ...(raglan ? { patternId: pattern.id, markPage: 2, markY: 0.257, size: 2, step: 9 } : {}),
        ownerId,
        yarns: { create: yarns.map((yarn) => ({ ...yarn, ownerId })) },
        costs: { create: costs.map((line) => ({ ...line, ownerId })) },
        needles: { create: needles.map((needle) => ({ ...needle, ownerId })) },
        // A note on the step being knitted, and one on a step already done.
        ...(raglan
          ? {
              stepNotes: {
                create: [
                  { ownerId, step: 9, text: "Strikkede 2 cm ekstra på ærmet – husk det på det andet." },
                  { ownerId, step: 3, text: "Brugte pind 3,5 i ribben." },
                ],
              },
            }
          : {}),
        counters: {
          // A press every quarter hour up to now, so the log and "last counted" have a past.
          create: counters.map((counter) => ({
            ...counter,
            ownerId,
            log: {
              create: Array.from({ length: counter.count }, (_, index) => ({
                ownerId,
                count: index + 1,
                at: new Date(Date.now() - (counter.count - index) * 15 * 60_000),
              })),
            },
          })),
        },
      },
    });
  }
}

export async function seedDemo(prisma: PrismaClient) {
  // Its own, and only its own: the homes by name and the people by address. Deleting a
  // home cascades to everything in it; deleting a person cascades to their memberships.
  await prisma.home.deleteMany({ where: { name: { in: Object.values(DEMO_HOMES).map((home) => home.name) } } });
  await prisma.user.deleteMany({ where: { email: { in: Object.values(DEMO_PEOPLE).map((person) => person.email) } } });

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  // Alex keeps the two baby shortcuts on the dashboard with the third place empty; Sam
  // has chosen nothing — so tiles and the empty places are both on screen in one seed.
  const alex = await prisma.user.create({
    data: { ...DEMO_PEOPLE.alex, passwordHash, dashboardTiles: ["sleep", "feed", "knit"] },
  });
  const sam = await prisma.user.create({ data: { ...DEMO_PEOPLE.sam, passwordHash } });
  const people = { alex, sam };

  const homes = {} as Record<DemoHomeKey, string>;
  for (const [key, spec] of Object.entries(DEMO_HOMES) as [DemoHomeKey, (typeof DEMO_HOMES)[DemoHomeKey]][]) {
    const home = await prisma.home.create({
      data: {
        name: spec.name,
        theme: spec.theme,
        language: spec.language,
        members: {
          create: [
            { userId: alex.id, role: "ADMIN" },
            { userId: sam.id, role: "USER" },
          ],
        },
      },
    });
    homes[key] = home.id;
    await prisma.inviteLink.create({
      data: {
        homeId: home.id,
        tokenHash: createHash("sha256").update(demoJoinToken(key)).digest("hex"),
        maxUses: 5,
        uses: 1,
        expiresAt: dueAtDaysFrom(7),
        createdById: alex.id,
      },
    });
    if (spec.livedIn) {
      await furnish(prisma, home.id, CONTENT[spec.language], people);
      await furnishBaby(prisma, home.id, spec.language, people);
    }
  }

  // Each lived-in home shares one recipe with the other, so "Shared with us" and a shared
  // recipe of one's own are both on screen.
  for (const [from, to] of [["flat", "da"], ["da", "flat"]] as const) {
    const recipe = await prisma.recipe.findFirstOrThrow({ where: { homeId: homes[from] }, orderBy: { createdAt: "asc" } });
    await prisma.recipeShare.create({ data: { recipeId: recipe.id, homeId: homes[to] } });
  }

  await prisma.user.updateMany({ where: { id: { in: [alex.id, sam.id] } }, data: { activeHomeId: homes.flat } });

  // A wardrobe is a person's own and follows them into every home, so it is seeded once,
  // for Alex: a piece of each kind, some with price and date, some without.
  await prisma.wardrobeItem.createMany({ data: DEMO_WARDROBE.map((piece) => ({ ...piece, ownerId: alex.id })) });
  await furnishKnitting(prisma, alex.id);
  return { people, homes };
}

/** `npm run db:demo`: the demo household in the dev database, and never a remote one. */
export async function seedDevDatabase() {
  refuseRemote(process.env.DATABASE_URL);
  const prisma = new PrismaClient();
  try {
    await seedDemo(prisma);
    console.log("Demo household ready:");
    for (const [key, spec] of Object.entries(DEMO_HOMES)) console.log(`  ${key.padEnd(6)} ${spec.name} (${spec.language})`);
    console.log(`Log in as ${DEMO_PEOPLE.alex.email} or ${DEMO_PEOPLE.sam.email}, password "${DEMO_PASSWORD}".`);
    console.log("Or: npm run screenshot -- /dashboard");
  } finally {
    await prisma.$disconnect();
  }
}

async function furnish(
  prisma: PrismaClient,
  homeId: string,
  content: Content,
  people: { alex: { id: string }; sam: { id: string } },
) {
  const now = new Date();

  const [weeknight, baking] = await Promise.all(
    content.categories.map((name) => prisma.recipeCategory.create({ data: { homeId, name } })),
  );

  // A picture on tonight's dinner, so the recipe page has one to open full screen
  // (`PhotoViewer`). Drawn here rather than shipped as a file: there is no image in the
  // repo, and a stand-in pattern is enough to show the viewer works.
  const picture = pngBytes(1200, 800);
  const thumb = pngBytes(600, 400);
  const dinnerPhoto = await prisma.photo.create({
    data: { homeId, contentType: "image/png", width: 1200, height: 800, bytes: picture, thumbWidth: 600, thumbHeight: 400, thumbBytes: thumb },
  });

  const recipes = [];
  for (const [index, recipe] of content.recipes.entries()) {
    recipes.push(
      await prisma.recipe.create({
        data: {
          homeId,
          title: recipe.title,
          ingredients: recipe.ingredients.join("\n"),
          instructions: recipe.steps.join("\n"),
          totalTimeMinutes: recipe.minutes,
          servings: recipe.servings,
          photoId: index === 0 ? dinnerPhoto.id : null,
          createdById: people.alex.id,
          // The last one is the cake; the rest are dinners.
          categories: { create: { categoryId: (index === content.recipes.length - 1 ? baking : weeknight)!.id } },
          ratings: { create: [{ userId: people.alex.id, hearts: 5 - (index % 2) }, { userId: people.sam.id, hearts: 4 }] },
        },
      }),
    );
  }

  // Tonight, tomorrow, leftovers the day after, and one later in the week.
  const day = (offset: number) => todayInZone(new Date(now.getTime() + offset * DAY));
  await prisma.mealPlan.createMany({
    data: [
      { homeId, date: day(0), recipeId: recipes[0]!.id },
      { homeId, date: day(1), recipeId: recipes[1]!.id },
      { homeId, date: day(2), leftoverOf: day(1) },
      { homeId, date: day(4), recipeId: recipes[2]!.id },
    ],
  });

  for (const list of content.lists) {
    const made = await prisma.list.create({
      data: {
        homeId,
        title: list.title,
        emoji: list.emoji ?? null,
        grouping: list.grouping ?? "NONE",
        categories: {
          create: (list.categories ?? []).map((name, position) => ({ name, position: position + 1 })),
        },
        trackAmounts: list.trackAmounts ?? false,
        createdById: people.alex.id,
        items: {
          create: list.items.map((item, position) => ({
            text: item.text,
            amount: item.amount ?? 1,
            done: item.done ?? false,
            completedById: item.done ? people.sam.id : null,
            position,
          })),
        },
      },
    });
    // Each item under the heading it names, on a list kept in its own categories. Matched
    // by position, not text: one list can hold the same thing under two headings.
    const headings = await prisma.listCategory.findMany({ where: { listId: made.id } });
    for (const item of await prisma.listItem.findMany({ where: { listId: made.id } })) {
      const name = list.items[item.position]?.category;
      const heading = headings.find((candidate) => candidate.name === name);
      if (heading) {
        await prisma.listItem.update({ where: { id: item.id }, data: { categoryId: heading.id } });
      }
    }
    const placed = list.items.filter((item) => item.aisle);
    if (placed.length > 0) {
      await prisma.aisleChoice.createMany({
        data: placed.map((item) => ({ homeId, key: pantryKey(item.text), aisle: item.aisle! })),
        skipDuplicates: true,
      });
    }
  }

  // "Send to Nemlig" is drawn only for a home with a login, and a login is kept only
  // where it can be sealed. The password is the stub's (e2e/helpers/nemlig-stub.mjs),
  // which accepts anything but "wrong-password" — run it and set NEMLIG_BASE_URL to
  // screenshot the review. Danish has "your usual" milk already chosen, so the review
  // shows a remembered product beside the guessed ones.
  if (canSealSecrets() && content.lists.length > 0) {
    await prisma.nemligAccount.create({
      data: { homeId, username: "alex@example.com", password: sealSecret("demo-password") },
    });
    await prisma.nemligChoice.create({
      data: { homeId, key: pantryKey("Letmælk"), productId: "5002", name: "Økologisk sødmælk", imageUrl: null },
    });
  }

  let turn = 0;
  for (const task of content.tasks) {
    const created = await prisma.task.create({
      data: {
        homeId,
        title: task.title,
        intervalDays: task.interval,
        nextDueAt: dueAtDaysFrom(task.days, now),
        lastCompletedAt: task.done ? new Date(now.getTime() - DAY) : null,
        createdById: people.alex.id,
        assigneeId: task.who ? people[task.who].id : null,
      },
    });
    // Settings' "Done" tab: a recurring task done every interval for the last three months,
    // by whoever it is for or by turns, and a finished one-off done yesterday.
    const presses: Date[] = [];
    if (task.interval !== null) {
      for (let back = task.interval - task.days; back <= 85; back += task.interval) {
        presses.push(new Date(now.getTime() - back * DAY));
      }
    } else if (task.done) {
      presses.push(new Date(now.getTime() - DAY));
    }
    if (presses.length > 0) {
      await prisma.taskCompletion.createMany({
        data: presses.map((completedAt) => ({
          homeId,
          taskId: created.id,
          title: task.title,
          userId: people[task.who ?? (turn++ % 2 === 0 ? "alex" : "sam")].id,
          completedAt,
        })),
      });
    }
  }

  await prisma.pantryItem.createMany({
    data: content.pantry.map((entry) => ({
      homeId,
      name: entry.name,
      key: pantryKey(entry.name),
      quantity: entry.quantity,
      measure: entry.measure ?? "PIECES",
      category: entry.shelf,
      expiresOn: entry.expiresInDays === undefined ? null : day(entry.expiresInDays),
    })),
  });

  // A streak: a list cleared this week and the week before.
  await prisma.clearedWeek.createMany({
    data: [weekStartInZone(now), weekStartInZone(new Date(now.getTime() - 7 * DAY))].map((week) => ({ homeId, week })),
  });
}

/**
 * A year and a bit of firsts, so the milestones tab has a timeline with month headings,
 * ages, a note and a chosen face — and one exactly a year ago today, so the dashboard's
 * quiet-day line has something to remember.
 */
async function furnishMilestones(
  prisma: PrismaClient,
  homeId: string,
  babyId: string,
  born: string,
  language: "EN" | "DA",
  people: { alex: { id: string }; sam: { id: string } },
) {
  const da = language === "DA";
  const today = todayInZone();
  const [y, m, d] = today.split("-").map(Number) as [number, number, number];
  const yearAgo = new Date(Date.UTC(y - 1, m - 1, d, 12)).toISOString().slice(0, 10);
  // The first steps carry a picture, so the big card's banner has one to draw; the first
  // smile is big without one, so the large face shows too.
  const steps = await prisma.photo.create({
    data: { homeId, contentType: "image/png", width: 1200, height: 800, bytes: pngBytes(1200, 800), thumbWidth: 600, thumbHeight: 400, thumbBytes: pngBytes(600, 400) },
  });
  const rows: { date: string; title: string; note?: string; emoji?: string; big?: boolean; photoId?: string }[] = [
    { date: shiftDay(born, 38), title: da ? "Første smil" : "First smile", big: true, note: da ? "Til far, ved puslebordet. Vi grinede begge to." : "At Dad, on the changing table. We both laughed." },
    { date: shiftDay(born, 95), title: da ? "Grinede højt" : "Laughed out loud" },
    { date: shiftDay(born, 140), title: da ? "Vendte sig" : "Rolled over" },
    { date: shiftDay(born, 178), title: da ? "Første grød" : "First solid food", note: da ? "Havregrød. Det meste endte på hagesmækken." : "Porridge. Most of it ended up on the bib." },
    { date: yearAgo, title: da ? "Første tand" : "First tooth", note: da ? "Nederst i midten. Endelig!" : "Bottom middle. Finally!" },
    { date: shiftDay(born, 300), title: da ? "Lærte at kravle" : "Started crawling", note: da ? "Baglæns først, så forlæns efter kattens hale." : "Backwards first, then forwards after the cat's tail." },
    { date: shiftDay(born, 352), title: da ? "Første skridt" : "First steps", emoji: "🎉", big: true, photoId: steps.id, note: da ? "Tre skridt hen til mor i stuen." : "Three steps across the living room to Mum." },
    { date: shiftDay(born, 395), title: da ? "Første ord: \"mor\"" : "First word: \"mama\"" },
  ];
  await prisma.babyMilestone.createMany({
    data: rows
      .filter((row) => row.date <= today)
      .map((row, at) => ({ ...row, homeId, babyId, createdById: (at % 2 ? people.sam : people.alex).id })),
  });
}

/**
 * The health visitor's visits, so the growth tab has three charts with a line on them:
 * a girl running a little above the middle on weight, near it on length and head, and one
 * visit (the kitchen scale) with a weight alone.
 */
async function furnishGrowth(
  prisma: PrismaClient,
  homeId: string,
  babyId: string,
  born: string,
  people: { alex: { id: string }; sam: { id: string } },
) {
  const today = todayInZone();
  // [days old, grams, mm long, mm round the head]
  const visits: [number, number, number | null, number | null][] = [
    [0, 3350, 495, 340],
    [8, 3420, 505, 348],
    [35, 4600, 549, 372],
    [60, 5450, 580, 388],
    [122, 6750, 628, 410],
    [150, 7100, null, null],
    [183, 7650, 665, 425],
    [274, 8550, 711, 440],
    [365, 9350, 748, 452],
  ];
  await prisma.babyGrowth.createMany({
    data: visits
      .map(([days, grams, length, head], at) => ({
        homeId,
        babyId,
        date: shiftDay(born, days),
        weightGrams: grams,
        lengthMm: length,
        headMm: head,
        createdById: (at % 2 ? people.sam : people.alex).id,
      }))
      .filter((row) => row.date <= today),
  });
}

/**
 * A baby log a fortnight deep, so the timeline, the strip and the charts have something
 * to draw: nights across midnight, three naps, breast, bottle and solids, nappies — and,
 * when the seed runs in the middle of a nap, that nap still running. Jittered by the day
 * so the charts do not draw seven identical rows.
 */
async function furnishBaby(
  prisma: PrismaClient,
  homeId: string,
  language: "EN" | "DA",
  people: { alex: { id: string }; sam: { id: string } },
) {
  const now = new Date();
  const born = shiftDay(todayInZone(now), -410);
  const baby = await prisma.baby.create({ data: { homeId, name: "Ella", bornOn: born, sex: "GIRL" } });
  await furnishMilestones(prisma, homeId, baby.id, born, language, people);
  await furnishGrowth(prisma, homeId, baby.id, born, people);
  const solids = language === "DA" ? ["Grød", "Banan", "Gulerodsmos", "Pære"] : ["Porridge", "Banana", "Carrot purée", "Pear"];
  const rows: Prisma.BabyEventCreateManyInput[] = [];
  const at = (day: string, hours: number) => new Date(dayStartInstant(day).getTime() + hours * 3_600_000);
  const today = todayInZone(now);

  for (let back = 14; back >= 0; back--) {
    const day = shiftDay(today, -back);
    const j = ((back * 37) % 7) / 12 - 0.25; // up to a quarter-hour either way
    const who = (back % 2 === 0 ? people.alex : people.sam).id;
    const add = (row: Omit<Prisma.BabyEventCreateManyInput, "homeId" | "babyId" | "createdById">) => {
      if ((row.startedAt as Date) > now) return;
      const endedAt = row.endedAt as Date | null | undefined;
      rows.push({ ...row, endedAt: endedAt && endedAt > now ? (row.kind === "SLEEP" ? null : now) : endedAt, homeId, babyId: baby.id, createdById: who });
    };
    const breast = (left: number, right: number, lastSide: "LEFT" | "RIGHT") => ({
      method: "BREAST", left: left * 60, right: right * 60, running: null, runningSince: null, lastSide,
    });

    // Yesterday's evening nap ran on into the night: a quarter hour of nap, then night from 18:30.
    const bedtime = back === 1 ? 18.25 : 19.5 + j;
    add({ kind: "SLEEP", startedAt: at(day, bedtime), endedAt: at(shiftDay(day, 1), 6.25 + j), details: { night: null } });
    for (const [from, to] of [[9.6, 10.6], [12.75, 14.25], [16.5, 17.1]] as const) {
      add({ kind: "SLEEP", startedAt: at(day, from + j), endedAt: at(day, to + j), details: { night: null } });
    }
    add({ kind: "FEED", startedAt: at(day, 3 + j), endedAt: at(day, 3.3 + j), details: breast(10, 8, "RIGHT") });
    add({ kind: "FEED", startedAt: at(day, 6.5 + j), endedAt: at(day, 6.8 + j), details: breast(12, 6, "LEFT") });
    add({ kind: "FEED", startedAt: at(day, 9.25), details: { method: "SOLID", food: solids[back % 2]! } });
    add({ kind: "FEED", startedAt: at(day, 10.9 + j), details: { method: "BOTTLE", milk: "FORMULA", ml: 120 } });
    add({ kind: "FEED", startedAt: at(day, 14.4 + j), endedAt: at(day, 14.7 + j), details: breast(9, 11, "RIGHT") });
    add({ kind: "FEED", startedAt: at(day, 16 + j), details: { method: "BOTTLE", milk: "BREAST_MILK", ml: 150 } });
    add({ kind: "FEED", startedAt: at(day, 18.3), details: { method: "SOLID", food: solids[2 + (back % 2)]! } });
    add({ kind: "FEED", startedAt: at(day, 19.1 + j), endedAt: at(day, 19.4 + j), details: breast(8, 10, "LEFT") });
    for (const [hour, wet, dirty] of [[6.7, true, false], [9.5, true, true], [12, true, false], [14.5, false, true], [17.2, true, false], [19.2, true, false]] as const) {
      add({ kind: "DIAPER", startedAt: at(day, hour + j), details: { wet, dirty } });
    }
  }
  // A feed finished ten minutes ago, so the feed sheet offers to carry it on.
  rows.push({
    kind: "FEED",
    startedAt: new Date(now.getTime() - 25 * 60_000),
    endedAt: new Date(now.getTime() - 10 * 60_000),
    details: { method: "BREAST", left: 9 * 60, right: 6 * 60, running: null, runningSince: null, lastSide: "RIGHT" },
    homeId,
    babyId: baby.id,
    createdById: people.alex.id,
  });
  // A nap stopped five minutes ago, woken once already, so the sleep button offers to
  // carry it on — unless the seed ran during a nap, which is then the one running.
  if (!rows.some((row) => row.kind === "SLEEP" && !row.endedAt)) {
    rows.push({
      kind: "SLEEP",
      startedAt: new Date(now.getTime() - 85 * 60_000),
      endedAt: new Date(now.getTime() - 5 * 60_000),
      details: { night: null, awake: 4 * 60 },
      homeId,
      babyId: baby.id,
      createdById: people.sam.id,
    });
  }
  await prisma.babyEvent.createMany({ data: rows });
}
