import type { Phrase, Plural } from "./say";

/**
 * What every screen shares: the frame around the app (the tabs, the header, the way
 * out), and the handful of words — Edit, Delete, Cancel, Saving… — that mean the same
 * thing wherever they appear rather than belonging to any one page.
 */
export const APP = {
  meta: {
    description: {
      EN: "Lists, recurring tasks and recipes for your home.",
      DA: "Lister, tilbagevendende opgaver og opskrifter til jeres hjem.",
    },
  },
  nav: {
    dashboard: { EN: "Home", DA: "Hjem" },
    food: { EN: "Food", DA: "Mad" },
    lists: { EN: "Lists", DA: "Lister" },
    tasks: { EN: "Tasks", DA: "Opgaver" },
    baby: { EN: "Baby", DA: "Baby" },
    wardrobe: { EN: "Wardrobe", DA: "Garderobe" },
    knitting: { EN: "Knitting", DA: "Strik" },
  },
  /** The segments inside a tab — a tab is an area, and these are its pages. */
  sections: {
    meals: { EN: "Plan", DA: "Madplan" },
    recipes: { EN: "Recipes", DA: "Opskrifter" },
    lists: { EN: "Lists", DA: "Lister" },
    supplies: { EN: "Supplies", DA: "Forråd" },
    babyLog: { EN: "Log", DA: "Logbog" },
    babyCharts: { EN: "Charts", DA: "Grafer" },
    babyMilestones: { EN: "Milestones", DA: "Milepæle" },
    babyGrowth: { EN: "Growth", DA: "Vækst" },
    clothes: { EN: "Clothes", DA: "Tøj" },
    outfits: { EN: "Outfits", DA: "Outfits" },
    outfitPlan: { EN: "Calendar", DA: "Kalender" },
    knittingProjects: { EN: "Projects", DA: "Projekter" },
    yarn: { EN: "Yarn", DA: "Garn" },
    patterns: { EN: "Patterns", DA: "Opskrifter" },
    // Settings' tabs (`SETTINGS_TABS`): six to a pill, so one short word each.
    home: { EN: "Home", DA: "Hjem" },
    modules: { EN: "Modules", DA: "Moduler" },
    members: { EN: "People", DA: "Personer" },
    categories: { EN: "Sorting", DA: "Sortering" },
    done: { EN: "Done", DA: "Klaret" },
    status: { EN: "Status", DA: "Status" },
  },
  logOut: { EN: "Log out", DA: "Log ud" },
  /** The full-screen picture (`PhotoViewer`). */
  photo: {
    open: { EN: "Show the picture full screen", DA: "Vis billedet i fuld skærm" },
    close: { EN: "Close picture", DA: "Luk billede" },
    previous: { EN: "Previous picture", DA: "Forrige billede" },
    next: { EN: "Next picture", DA: "Næste billede" },
    ofCount: { EN: "{name} ({n} of {count})", DA: "{name} ({n} af {count})" },
  },
  /** The dashboard's "+", and the drawer it opens of things to make. */
  create: { EN: "Create", DA: "Opret" },

  /** The title on the reminder job's push notification — read with no session, in the
   *  home the task belongs to rather than whoever happens to be looking at a screen. */
  push: {
    taskDue: { EN: "Task due", DA: "Opgave forfalder" },
    /** The morning's one notification when more than one task is waiting for somebody;
     *  the body names them. */
    tasksDue: {
      EN: { one: "{count} task due", other: "{count} tasks due" },
      DA: { one: "{count} opgave forfalder", other: "{count} opgaver forfalder" },
    },
    /** Recipes another home has shared; the body names them. */
    recipesShared: {
      EN: { one: "{home} shared {count} recipe with you", other: "{home} shared {count} recipes with you" },
      DA: { one: "{home} har delt {count} opskrift med jer", other: "{home} har delt {count} opskrifter med jer" },
    },
    testBody: { EN: "Notifications are working.", DA: "Notifikationerne virker." },
    /** A cook-mode timer run out on a phone whose page was not running; the title is the
     *  recipe's own. */
    timerDone: { EN: "The timer for step {number} is done", DA: "Timeren til trin {number} er færdig" },
  },

  /** The two screens a page falls back to — something thrown, or nothing there. */
  error: {
    notYourHome: { EN: "Not your home", DA: "Ikke dit hjem" },
    notYourHomeBody: {
      EN: "That belongs to a different home, so it cannot be opened from here.",
      DA: "Det hører til et andet hjem, så det kan ikke åbnes herfra.",
    },
    somethingWrong: { EN: "Something went wrong", DA: "Noget gik galt" },
    somethingWrongBody: {
      EN: "The page could not be loaded. Trying again often clears it.",
      DA: "Siden kunne ikke indlæses. Ofte hjælper det at prøve igen.",
    },
    tryAgain: { EN: "Try again", DA: "Prøv igen" },
    backToDashboard: { EN: "Back to the dashboard", DA: "Tilbage til forsiden" },
    notFound: { EN: "Not found", DA: "Ikke fundet" },
    notFoundBody: {
      EN: "This page does not exist, or it belongs to a different home.",
      DA: "Siden findes ikke, eller den hører til et andet hjem.",
    },
  },

  /** The header's home menu — pantry, settings, profile, and the other homes. */
  homeMenu: {
    ariaLabel: { EN: "{name} — home menu", DA: "{name} — hjemmemenu" },
    menuLabel: { EN: "This home and you", DA: "Dette hjem og dig" },
    pantry: { EN: "Supplies", DA: "Forråd" },
    settings: { EN: "Settings", DA: "Indstillinger" },
    profile: { EN: "Profile", DA: "Profil" },
    admin: { EN: "Admin", DA: "Admin" },
    current: { EN: "Current", DA: "Nuværende" },
    allHomes: { EN: "All your homes", DA: "Alle dine hjem" },
  },

  edit: { EN: "Edit", DA: "Rediger" },
  delete: { EN: "Delete", DA: "Slet" },
  cancel: { EN: "Cancel", DA: "Annuller" },
  save: { EN: "Save", DA: "Gem" },
  saveChanges: { EN: "Save changes", DA: "Gem ændringer" },
  saving: { EN: "Saving…", DA: "Gemmer…" },
  added: { EN: "Added.", DA: "Tilføjet." },
  /** `ConfirmButton`/`ConfirmDialog`'s own default title — every destructive sheet in
   *  the app that does not name its own question. */
  areYouSure: { EN: "Are you sure?", DA: "Er du sikker?" },
  /** A destructive action's pending state — the same word wherever a delete is in flight. */
  working: { EN: "Working…", DA: "Arbejder…" },
  /** Every sheet's own close button. */
  close: { EN: "Close", DA: "Luk" },
  /** The three dots' own accessible name, when they carry no face of their own. */
  actionsFor: { EN: "Actions for {name}", DA: "Handlinger for {name}" },

  /** "Add to list", shared by a recipe page, the meal plan and the pantry. */
  addToList: {
    label: { EN: "Add to list", DA: "Tilføj til liste" },
    adding: { EN: "Adding…", DA: "Tilføjer…" },
    addedTo: { EN: "Added to {list}.", DA: "Tilføjet til {list}." },
    noLists: {
      EN: "No lists track amounts yet — turn that on for one, then come back.",
      DA: "Ingen lister holder styr på mængder endnu — slå det til for en, og kom så tilbage.",
    },
    open: {
      EN: { one: "{count} open", other: "{count} open" },
      DA: { one: "{count} åben", other: "{count} åbne" },
    },
    decisionTitle: { EN: "Already have some of this?", DA: "Har I allerede noget af det?" },
    decisionHelp: {
      EN: "These look like things you already have, so none are added yet. Check any you still want on the list.",
      DA: "Det ser ud som om I allerede har det her, så intet er tilføjet endnu. Marker det, I alligevel skal bruge på listen.",
    },
    addChecked: { EN: "Add checked", DA: "Tilføj markerede" },
  },
} as const satisfies Record<string, Phrase | Plural | Record<string, Phrase | Plural>>;
