import type { Phrase, Plural } from "./say";

/** The household's holiday — on `/tasks`, and on the dashboard while away and just back. */
export const HOLIDAY = {
  button: { EN: "Holiday", DA: "Ferie" },
  title: { EN: "Going on holiday", DA: "På ferie" },
  explain: {
    EN: "Until you are home again nobody in the home gets reminders, and the front page shows no tasks. Nothing is moved.",
    DA: "Indtil I er hjemme igen, får ingen i hjemmet påmindelser, og forsiden viser ingen opgaver. Intet bliver flyttet.",
  },
  homeAgainLabel: { EN: "Home again on", DA: "Hjemme igen den" },
  start: { EN: "Start holiday", DA: "Start ferien" },
  dateInvalid: { EN: "Choose a day after today.", DA: "Vælg en dag efter i dag." },
  tooFar: { EN: "A holiday can be at most a year.", DA: "En ferie kan højst vare et år." },

  awayTitle: { EN: "On holiday", DA: "På ferie" },
  awayUntil: {
    EN: "Home again {day}. No reminders until then, and the front page shows no tasks.",
    DA: "Hjemme igen {day}. Ingen påmindelser indtil da, og forsiden viser ingen opgaver.",
  },
  endNow: { EN: "We are home", DA: "Vi er hjemme" },
  /** The line under the dashboard's greeting while away. */
  awayLine: { EN: "Enjoy the holiday · home again {day}", DA: "God ferie · hjemme igen {day}" },

  backTitle: { EN: "Welcome home", DA: "Velkommen hjem" },
  backFell: {
    EN: { one: "{count} job fell due while you were away.", other: "{count} jobs fell due while you were away." },
    DA: { one: "{count} opgave blev forfalden, mens I var væk.", other: "{count} opgaver blev forfaldne, mens I var væk." },
  },
  spread: { EN: "Spread over the week", DA: "Fordel over ugen" },
  noThanks: { EN: "No thanks", DA: "Nej tak" },
  move: { EN: "{task} → {day}", DA: "{task} → {day}" },
} as const satisfies Record<string, Phrase | Plural>;
