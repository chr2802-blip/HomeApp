
/** The wardrobe tab — clothes, outfits and the calendar they are planned on. */
export const WARDROBE = {
  clothesTitle: { EN: "Wardrobe", DA: "Garderobe" },
  clothesSummary: {
    EN: { one: "{count} piece · {total} in all", other: "{count} pieces · {total} in all" },
    DA: { one: "{count} ting · {total} i alt", other: "{count} ting · {total} i alt" },
  },
  allKinds: { EN: "All", DA: "Alle" },
  worn: {
    EN: { one: "worn {count} time", other: "worn {count} times" },
    DA: { one: "brugt {count} gang", other: "brugt {count} gange" },
  },
  neverWorn: { EN: "Never worn", DA: "Aldrig brugt" },
  handmade: { EN: "Made by me", DA: "Lavet selv" },
  outfitsTitle: { EN: "Outfits", DA: "Outfits" },
  outfitsIntro: {
    EN: "Put your clothes together every which way.",
    DA: "Sæt dit tøj sammen på kryds og tværs.",
  },
  pieces: {
    EN: { one: "{count} piece", other: "{count} pieces" },
    DA: { one: "{count} del", other: "{count} dele" },
  },
  planTitle: { EN: "This week", DA: "Denne uge" },
  newPiece: { EN: "Add clothes", DA: "Tilføj tøj" },
  addPiece: { EN: "Add", DA: "Tilføj" },
  editPiece: { EN: "Edit clothes", DA: "Ret tøj" },
  deletePiece: { EN: "Delete clothes", DA: "Slet tøj" },
  deleteMessage: {
    EN: "{name} goes from your wardrobe for good.",
    DA: "{name} forsvinder fra din garderobe for altid.",
  },
  name: { EN: "What is it?", DA: "Hvad er det?" },
  namePlaceholder: { EN: "Blue linen shirt", DA: "Blå hørskjorte" },
  gone: { EN: "That piece is no longer in your wardrobe.", DA: "Det stykke tøj er ikke længere i din garderobe." },
  nameRequired: { EN: "Give it a name.", DA: "Giv det et navn." },
  kind: { EN: "Kind", DA: "Type" },
  season: { EN: "Season", DA: "Sæson" },
  occasion: { EN: "Worn for", DA: "Bruges til" },
  price: { EN: "Price (kr)", DA: "Pris (kr)" },
  priceInvalid: { EN: "Write the price as a number of kroner.", DA: "Skriv prisen som et antal kroner." },
  boughtOn: { EN: "Bought", DA: "Købt" },
  dayInvalid: { EN: "That date could not be read.", DA: "Den dato kunne ikke læses." },
  photoHint: {
    EN: "A photo on a plain background makes outfits easier to picture.",
    DA: "Et billede på en rolig baggrund gør det lettere at se outfits for sig.",
  },
  emptyTitle: { EN: "Your wardrobe is empty", DA: "Din garderobe er tom" },
  emptyBody: {
    EN: "Add the clothes you wear, and put them together into outfits afterwards.",
    DA: "Tilføj det tøj, du går i, og sæt det sammen til outfits bagefter.",
  },
  noneOfKind: { EN: "Nothing of this kind yet.", DA: "Intet af den type endnu." },
  privateNote: {
    EN: "Only you can see your wardrobe.",
    DA: "Kun du kan se din garderobe.",
  },
  summary: {
    EN: { one: "{count} piece", other: "{count} pieces" },
    DA: { one: "{count} styk tøj", other: "{count} styk tøj" },
  },
  summaryWithTotal: {
    EN: { one: "{count} piece · {total}", other: "{count} pieces · {total}" },
    DA: { one: "{count} styk tøj · {total}", other: "{count} styk tøj · {total}" },
  },
  notPlanned: { EN: "Nothing planned", DA: "Ikke planlagt" },
} as const;

/** What each kind, season and occasion is called. Keyed by the enum, so none is missed. */
export const WARDROBE_KIND = {
  TOP: { EN: "Tops", DA: "Overdele" },
  KNIT: { EN: "Knitwear", DA: "Strik" },
  BOTTOM: { EN: "Trousers & skirts", DA: "Bukser & nederdele" },
  DRESS: { EN: "Dresses", DA: "Kjoler" },
  OUTERWEAR: { EN: "Coats", DA: "Overtøj" },
  SHOES: { EN: "Shoes", DA: "Sko" },
  BAG: { EN: "Bags", DA: "Tasker" },
  ACCESSORY: { EN: "Accessories", DA: "Tilbehør" },
} as const;

export const WARDROBE_SEASON = {
  ALL_YEAR: { EN: "All year", DA: "Hele året" },
  SUMMER: { EN: "Summer", DA: "Sommer" },
  WINTER: { EN: "Winter", DA: "Vinter" },
} as const;

export const WARDROBE_OCCASION = {
  BOTH: { EN: "Both", DA: "Begge" },
  WORK: { EN: "Work", DA: "Arbejde" },
  LEISURE: { EN: "Free time", DA: "Fritid" },
} as const;

/** The knitting tab — projects, the yarn stash and patterns. */
export const KNITTING = {
  projectsTitle: { EN: "Knitting projects", DA: "Strikkeprojekter" },
  yarnTitle: { EN: "Yarn", DA: "Garn" },
  patternsTitle: { EN: "Patterns", DA: "Opskrifter" },
  needles: { EN: "Needles {size}", DA: "Pinde {size}" },
  comingSoon: { EN: "Coming soon.", DA: "Kommer snart." },
} as const;
