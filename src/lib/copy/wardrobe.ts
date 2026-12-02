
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
  notPlanned: { EN: "Nothing planned", DA: "Ikke planlagt" },
} as const;

/** The knitting tab — projects, the yarn stash and patterns. */
export const KNITTING = {
  projectsTitle: { EN: "Knitting projects", DA: "Strikkeprojekter" },
  yarnTitle: { EN: "Yarn", DA: "Garn" },
  patternsTitle: { EN: "Patterns", DA: "Opskrifter" },
  needles: { EN: "Needles {size}", DA: "Pinde {size}" },
  comingSoon: { EN: "Coming soon.", DA: "Kommer snart." },
} as const;
