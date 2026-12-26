import type { ModuleKey } from "@/lib/modules";
import type { Phrase } from "./say";

/** Switching parts of the app off for one home: the card on `/settings`, and the page
 *  somebody meets who opens one that is off. The names are the tabs' own (`APP.nav`). */
export const MODULE_COPY = {
  heading: { EN: "Modules", DA: "Moduler" },
  hint: {
    EN: "What this home uses. Something switched off is hidden for everyone in the home — nothing is deleted, and it is all there again when you switch it back on.",
    DA: "Det, dette hjem bruger. Det, der er slået fra, skjules for alle i hjemmet — intet slettes, og det hele er der igen, når I slår det til.",
  },
  offTitle: { EN: "{module} is switched off", DA: "{module} er slået fra" },
  offBody: {
    EN: "This home doesn't use it at the moment. Nothing has been deleted.",
    DA: "Hjemmet bruger det ikke lige nu. Intet er slettet.",
  },
  toSettings: { EN: "Switch it on in Settings", DA: "Slå det til i Indstillinger" },
  toHome: { EN: "Go to the front page", DA: "Gå til forsiden" },
} as const satisfies Record<string, Phrase>;

/** What goes with each module, under its name on the card. */
export const MODULE_HINTS = {
  food: { EN: "Recipes, meal plan and dinner", DA: "Opskrifter, madplan og aftensmad" },
  lists: { EN: "Lists and the pantry", DA: "Lister og forråd" },
  tasks: { EN: "Jobs and their reminders", DA: "Opgaver og påmindelser om dem" },
  baby: { EN: "Log, charts and milestones", DA: "Logbog, grafer og milepæle" },
  wardrobe: { EN: "Clothes and outfits", DA: "Tøj og outfits" },
  knitting: { EN: "Projects, yarn and patterns", DA: "Projekter, garn og opskrifter" },
} as const satisfies Record<ModuleKey, Phrase>;
