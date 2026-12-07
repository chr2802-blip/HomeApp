import type { Phrase, Plural } from "./say";

/** `/tasks`, a task's own card, and everything on it. */
export const TASKS = {
  title: { EN: "Tasks", DA: "Opgaver" },
  description: {
    EN: "A one-off is done when it is done. Complete a repeating task and it schedules itself again after the interval you set.",
    DA: "En engangsopgave er klaret, når den er klaret. Fuldfør en tilbagevendende opgave, og den planlægger sig selv igen efter det interval, I har sat.",
  },
  newTask: { EN: "New task", DA: "Ny opgave" },
  addTask: { EN: "Add task", DA: "Tilføj opgave" },
  task: { EN: "Task", DA: "Opgave" },
  namePlaceholder: { EN: "Water the plants", DA: "Vand planterne" },
  dueDate: { EN: "Due date", DA: "Forfaldsdato" },
  notesOptional: { EN: "Notes (optional)", DA: "Noter (valgfrit)" },
  photoHint: {
    EN: "Optional — a picture of the filter, the plant, the meter.",
    DA: "Valgfrit — et billede af filteret, planten, måleren.",
  },
  empty: {
    EN: "No chores written down yet. Lucky you — or add the first one above.",
    DA: "Ingen pligter skrevet ned endnu. Heldige jer — eller tilføj den første ovenfor.",
  },
  allDone: { EN: "Everything is done. Feet up — you have earned it.", DA: "Alt er klaret. Fødderne op — det har I fortjent." },
  done: { EN: "Done ({count})", DA: "Afsluttede ({count})" },
  searchTasks: { EN: "Search tasks", DA: "Søg i opgaver" },
  noMatch: { EN: "No task matches “{query}”.", DA: "Ingen opgave matcher “{query}”." },

  // The card's summary
  doneBadge: { EN: "Done", DA: "Klaret" },
  forName: { EN: "For {name}", DA: "Til {name}" },
  doneOn: { EN: "{rhythm} · done {when}", DA: "{rhythm} · klaret {when}" },
  lastDoneOn: { EN: "{rhythm} · last done {when}", DA: "{rhythm} · sidst klaret {when}" },
  neverCompleted: { EN: "{rhythm} · never completed", DA: "{rhythm} · aldrig udført" },

  // The task's own page
  repeatsRow: { EN: "Repeats", DA: "Gentages" },
  assignedRow: { EN: "For", DA: "Til" },
  everyone: { EN: "Everyone", DA: "Alle" },
  lastDoneRow: { EN: "Last done", DA: "Sidst klaret" },
  neverDone: { EN: "Not yet", DA: "Endnu ikke" },

  // The edit sheet
  taskField: { EN: "Task", DA: "Opgave" },
  due: { EN: "Due", DA: "Forfalder" },
  nextDue: { EN: "Next due", DA: "Forfalder næste gang" },
  notes: { EN: "Notes", DA: "Noter" },
  editTask: { EN: "Edit task", DA: "Rediger opgave" },
  deleteTaskMessage: { EN: 'Delete the task "{title}"?', DA: 'Slet opgaven "{title}"?' },
  reopen: { EN: "Reopen", DA: "Genåbn" },
  markDone: { EN: "Mark done", DA: "Marker som klaret" },
  // A row's button, where "Mark done" would take the width the task's name needs.
  doneButton: { EN: "Done", DA: "Klaret" },
  snoozeToTomorrow: { EN: "Snooze to tomorrow", DA: "Udsæt til i morgen" },

  // RepeatField
  repeat: { EN: "Repeat", DA: "Gentag" },
  justOnce: { EN: "Just once", DA: "Kun én gang" },
  regularly: { EN: "Regularly", DA: "Regelmæssigt" },
  repeatEveryDays: { EN: "Repeat every (days)", DA: "Gentag hver (dage)" },

  // AssigneeField
  assignedTo: { EN: "Assigned to", DA: "Tildelt til" },
  everyoneInHome: { EN: "Everyone in the home", DA: "Alle i hjemmet" },
  assigneeHint: {
    EN: "Only the person named gets the reminder. Anyone in the home can still mark it done.",
    DA: "Kun den navngivne person får påmindelsen. Alle i hjemmet kan stadig markere den som klaret.",
  },

  // src/lib/tasks.ts — a dual-use lib module, so these take the language as an argument
  oneOff: { EN: "One-off", DA: "Engangsopgave" },
  // A Plural rather than the bare "Every {n} days" the English used to read even at
  // n=1: Danish's ordinal ("hver 1. dag") does not need the distinction, but writing
  // this as a Plural fixes the English grammar for free rather than leaving it broken
  // in both languages.
  everyNDays: {
    EN: { one: "Every {count} day", other: "Every {count} days" },
    DA: { one: "Hver {count}. dag", other: "Hver {count}. dag" },
  },
  intervalMessage: {
    EN: "Repeat every 1 to {max} days.",
    DA: "Gentag hver 1 til {max} dage.",
  },

  // src/app/actions/tasks.ts
  nameRequired: { EN: "Give the task a name.", DA: "Giv opgaven et navn." },
  notAMember: { EN: "That person is not in this home.", DA: "Den person er ikke i dette hjem." },
  firstDueNotReal: {
    EN: "That first due date is not a real date.",
    DA: "Den første forfaldsdato er ikke en rigtig dato.",
  },
  dueNotReal: {
    EN: "That due date is not a real date.",
    DA: "Den forfaldsdato er ikke en rigtig dato.",
  },

  // The balance analysis on /tasks (`TaskBalance`)
  balanceButton: { EN: "Analyse", DA: "Analysér" },
  balanceTitle: { EN: "How the jobs fall", DA: "Sådan falder opgaverne" },
  balanceWindow: {
    EN: "The next four weeks · {average} jobs a day on average",
    DA: "De næste fire uger · {average} opgaver om dagen i snit",
  },
  balanceBusiest: {
    EN: { one: "Busiest day: {day}, with {count} job", other: "Busiest day: {day}, with {count} jobs" },
    DA: { one: "Travleste dag: {day} med {count} opgave", other: "Travleste dag: {day} med {count} opgaver" },
  },
  balanceEven: {
    EN: "The jobs are spread evenly. Nothing worth moving.",
    DA: "Opgaverne er jævnt fordelt. Der er intet, der er værd at flytte.",
  },
  balanceUneven: {
    EN: "Some days carry a lot. Here is the best day for every job — each keeps its rhythm from the new day:",
    DA: "Nogle dage samler mange opgaver. Her er den bedste dag for hver opgave — hver beholder sin rytme fra den nye dag:",
  },
  balanceMoveAll: {
    EN: { one: "Move {count} job", other: "Move all {count} jobs" },
    DA: { one: "Flyt {count} opgave", other: "Flyt alle {count} opgaver" },
  },
  balanceStays: { EN: "Stays on {day}", DA: "Bliver på {day}" },
  balanceNothing: {
    EN: "No repeating jobs in the next four weeks, so there is nothing to spread out.",
    DA: "Ingen tilbagevendende opgaver de næste fire uger, så der er intet at fordele.",
  },
  balanceNow: { EN: "Now", DA: "Nu" },
  balanceAfter: { EN: "With the moves", DA: "Med flytningerne" },
  balanceChart: {
    EN: "Jobs per day over the next four weeks",
    DA: "Opgaver pr. dag de næste fire uger",
  },
  balanceWeekdays: { EN: "On average per weekday", DA: "I snit pr. ugedag" },
  balanceMove: { EN: "{from} → {to}", DA: "{from} → {to}" },
  balanceMoveButton: { EN: "Move", DA: "Flyt" },
  balanceMoved: { EN: "Moved", DA: "Flyttet" },
  balancePeople: { EN: "Who has what", DA: "Hvem har hvad" },
  balancePerWeek: { EN: "about {count} a week", DA: "ca. {count} om ugen" },
  balanceShared: {
    EN: "Jobs with no name on them are everybody's, and are not counted here.",
    DA: "Opgaver uden navn deles af alle og tælles ikke med her.",
  },
  balanceReassign: {
    EN: "{from} has the most. Hand “{task}” to {to}?",
    DA: "{from} har flest. Skal {to} overtage “{task}”?",
  },
  balanceReassignButton: { EN: "Give to {name}", DA: "Giv til {name}" },
  balanceNoNames: {
    EN: "No job has a person's name on it — the household shares them all.",
    DA: "Ingen opgaver har en persons navn på — husstanden deler dem alle.",
  },
} as const satisfies Record<string, Phrase | Plural>;
