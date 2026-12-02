/**
 * Stand-ins for the first look at the wardrobe and knitting tabs, before anything is
 * stored. Replaced by the database in the next step; nothing reads this but those pages.
 */
export type DemoItem = { id: string; name: string; kind: string; emoji: string; tint: string; price: number; worn: number };

export const DEMO_KINDS = ["Overdele", "Bukser", "Nederdele", "Kjoler", "Overtøj", "Sko", "Tilbehør"];

export const DEMO_ITEMS: DemoItem[] = [
  { id: "1", name: "Hvid skjorte", kind: "Overdele", emoji: "👔", tint: "#f4ede3", price: 499, worn: 12 },
  { id: "2", name: "Strikket cardigan", kind: "Overdele", emoji: "🧥", tint: "#e9d7c3", price: 0, worn: 8 },
  { id: "3", name: "Mørke jeans", kind: "Bukser", emoji: "👖", tint: "#d5dde8", price: 799, worn: 21 },
  { id: "4", name: "Plisseret nederdel", kind: "Nederdele", emoji: "👗", tint: "#ecd6de", price: 650, worn: 3 },
  { id: "5", name: "Loafers", kind: "Sko", emoji: "👞", tint: "#e0d2c4", price: 1200, worn: 15 },
  { id: "6", name: "Hvide sneakers", kind: "Sko", emoji: "👟", tint: "#f1efe9", price: 899, worn: 30 },
  { id: "7", name: "Uldfrakke", kind: "Overtøj", emoji: "🧥", tint: "#d9cab6", price: 2400, worn: 6 },
  { id: "8", name: "Silketørklæde", kind: "Tilbehør", emoji: "🧣", tint: "#f3dcc8", price: 350, worn: 0 },
];

export const DEMO_OUTFITS = [
  { id: "a", name: "Mandagsmøde", items: ["1", "3", "5"] },
  { id: "b", name: "Hyggelig fredag", items: ["2", "3", "6"] },
  { id: "c", name: "Middag ude", items: ["4", "2", "5", "8"] },
];

export const DEMO_WEEK = [
  { day: "Mandag 30.", outfit: 0 },
  { day: "Tirsdag 1.", outfit: 1 },
  { day: "Onsdag 2.", outfit: 2 },
  { day: "Torsdag 3.", outfit: null },
  { day: "Fredag 4.", outfit: null },
  { day: "Lørdag 5.", outfit: null },
  { day: "Søndag 6.", outfit: null },
];

export const DEMO_PROJECTS = [
  { id: "p1", name: "Sophie Scarf", yarn: "Sandnes Tynn Merinoull", needles: "4 mm", progress: 0.65, emoji: "🧣", tint: "#ecd6de" },
  { id: "p2", name: "Raglansweater", yarn: "Isager Alpaca 2", needles: "3,5 mm", progress: 0.2, emoji: "🧶", tint: "#d5dde8" },
];

export function demoItem(id: string): DemoItem {
  return DEMO_ITEMS.find((item) => item.id === id)!;
}
