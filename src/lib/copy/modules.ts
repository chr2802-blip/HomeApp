import type { ModuleKey } from "@/lib/modules";
import { APP } from "./app";
import type { Phrase } from "./say";

/** Switching parts of the app off for one home: the card on `/settings`, and the page
 *  somebody meets who opens one that is off. */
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

/** What each is called: a tab by its own name, the pantry as the side menu says it. */
export const MODULE_NAMES: Record<ModuleKey, Phrase> = {
  food: APP.nav.food,
  lists: APP.nav.lists,
  pantry: APP.homeMenu.pantry,
  tasks: APP.nav.tasks,
  baby: APP.nav.baby,
  wardrobe: APP.nav.wardrobe,
  knitting: APP.nav.knitting,
};

/** What goes with each module, under its name on the card. */
export const MODULE_HINTS = {
  food: { EN: "Recipes, meal plan and dinner", DA: "Opskrifter, madplan og aftensmad" },
  lists: { EN: "Shopping, packing and the rest", DA: "Indkøb, pakning og alt andet" },
  pantry: { EN: "What you have in at home", DA: "Det, I har derhjemme" },
  tasks: { EN: "Jobs and their reminders", DA: "Opgaver og påmindelser om dem" },
  baby: { EN: "Log, charts and milestones", DA: "Logbog, grafer og milepæle" },
  wardrobe: { EN: "Clothes and outfits", DA: "Tøj og outfits" },
  knitting: { EN: "Projects, yarn and patterns", DA: "Projekter, garn og opskrifter" },
} as const satisfies Record<ModuleKey, Phrase>;
