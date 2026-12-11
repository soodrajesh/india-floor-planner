import type { RoomType } from "./types";
import { CC0_FURNITURE, SYMBOL_SRC } from "./cc0Symbols";

export const DND_MIME = "application/x-gharsketch-object";

export type CatalogCategory =
  | "Rooms"
  | "Doors"
  | "Windows"
  | "Kitchen"
  | "Bath"
  | "Living"
  | "Bedroom"
  | "Utility"
  | "Structural"
  | "Indian";

export type CatalogKind = "room" | "opening" | "furniture";

export type OpeningStyle =
  | "single"
  | "double"
  | "sliding"
  | "bifold"
  | "pocket"
  | "doorway"
  | "main-gate"
  | "standard"
  | "sliding-window"
  | "french"
  | "ventilator"
  | "jaali";

export interface CatalogItem {
  id: string;
  name: string;
  category: CatalogCategory;
  kind: CatalogKind;
  widthFt: number;
  heightFt: number;
  icon: string;
  roomType?: RoomType;
  openingType?: "door" | "window";
  openingStyle?: OpeningStyle;
  fill?: string;
  /** Top-view SVG served from /public. */
  symbolFile?: string;
  /** Symbol dock group. Falls back to category when omitted. */
  symbolGroup?: string;
}

export const OBJECT_CATALOG: CatalogItem[] = [
  // Rooms (quick drops)
  { id: "room-living", name: "Living / Hall", category: "Rooms", kind: "room", widthFt: 14, heightFt: 12, icon: "🛋️", roomType: "living" },
  { id: "room-bedroom", name: "Bedroom", category: "Rooms", kind: "room", widthFt: 11, heightFt: 10, icon: "🛏️", roomType: "bedroom" },
  { id: "room-master", name: "Master Bedroom", category: "Rooms", kind: "room", widthFt: 13, heightFt: 12, icon: "🛏️", roomType: "master-bedroom" },
  { id: "room-kitchen", name: "Kitchen", category: "Rooms", kind: "room", widthFt: 10, heightFt: 8, icon: "🍳", roomType: "kitchen" },
  { id: "room-pooja", name: "Pooja Room", category: "Rooms", kind: "room", widthFt: 5, heightFt: 5, icon: "🪔", roomType: "pooja" },
  { id: "room-balcony", name: "Balcony", category: "Rooms", kind: "room", widthFt: 12, heightFt: 4, icon: "🌿", roomType: "balcony" },
  { id: "room-bath", name: "Bathroom", category: "Rooms", kind: "room", widthFt: 6, heightFt: 5, icon: "🚿", roomType: "bathroom" },
  { id: "room-utility", name: "Utility", category: "Rooms", kind: "room", widthFt: 5, heightFt: 4, icon: "🧺", roomType: "utility" },

  // Doors
  { id: "door-single", name: "Single Door", category: "Doors", kind: "opening", widthFt: 3, heightFt: 0.5, icon: "🚪", openingType: "door", openingStyle: "single" },
  { id: "door-double", name: "Double Door", category: "Doors", kind: "opening", widthFt: 5, heightFt: 0.5, icon: "🚪", openingType: "door", openingStyle: "double" },
  { id: "door-sliding", name: "Sliding Door", category: "Doors", kind: "opening", widthFt: 6, heightFt: 0.5, icon: "↔️", openingType: "door", openingStyle: "sliding" },
  { id: "door-bifold", name: "Bi-fold Door", category: "Doors", kind: "opening", widthFt: 4, heightFt: 0.5, icon: "📐", openingType: "door", openingStyle: "bifold" },
  { id: "door-pocket", name: "Pocket Door", category: "Doors", kind: "opening", widthFt: 3, heightFt: 0.5, icon: "🫥", openingType: "door", openingStyle: "pocket" },
  { id: "door-doorway", name: "Open Doorway", category: "Doors", kind: "opening", widthFt: 3, heightFt: 0.5, icon: "⬜", openingType: "door", openingStyle: "doorway" },
  { id: "door-main-gate", name: "Main Gate (10′)", category: "Doors", kind: "opening", widthFt: 10, heightFt: 0.75, icon: "🏠", openingType: "door", openingStyle: "main-gate" },

  // Windows
  { id: "win-standard", name: "Window", category: "Windows", kind: "opening", widthFt: 4, heightFt: 0.5, icon: "🪟", openingType: "window", openingStyle: "standard" },
  { id: "win-sliding", name: "Sliding Window", category: "Windows", kind: "opening", widthFt: 5, heightFt: 0.5, icon: "🪟", openingType: "window", openingStyle: "sliding-window" },
  { id: "win-french", name: "French Window", category: "Windows", kind: "opening", widthFt: 5, heightFt: 0.5, icon: "🌅", openingType: "window", openingStyle: "french" },
  { id: "win-ventilator", name: "Ventilator", category: "Windows", kind: "opening", widthFt: 2, heightFt: 0.4, icon: "💨", openingType: "window", openingStyle: "ventilator" },
  { id: "win-jaali", name: "Jaali Window", category: "Windows", kind: "opening", widthFt: 3, heightFt: 0.5, icon: "🕸️", openingType: "window", openingStyle: "jaali", symbolGroup: "windows" },

  // Drawn for this app. The CC0 set has no Indian household symbols.
  { id: "pooja-shelf", name: "Pooja Shelf", category: "Indian", kind: "furniture", widthFt: 3, heightFt: 1, icon: "🪔", fill: "#fef9c3", symbolGroup: "indian", symbolFile: "/symbols/india/pooja.svg" },
  { id: "mandir", name: "Mandir", category: "Indian", kind: "furniture", widthFt: 4, heightFt: 2, icon: "🛕", fill: "#fde68a", symbolGroup: "indian", symbolFile: "/symbols/india/mandir.svg" },
  { id: "mandir-unit", name: "Mandir Unit", category: "Indian", kind: "furniture", widthFt: 4, heightFt: 2, icon: "🛕", fill: "#fde68a", symbolGroup: "indian", symbolFile: "/symbols/india/mandir.svg" },
  { id: "divider-jaali", name: "Jaali Screen", category: "Indian", kind: "furniture", widthFt: 4, heightFt: 0.5, icon: "🕸️", fill: "#d6d3d1", symbolGroup: "indian", symbolFile: "/symbols/india/jaali.svg" },
  { id: "jhula", name: "Jhula", category: "Indian", kind: "furniture", widthFt: 4, heightFt: 2.5, icon: "🪑", fill: "#ffedd5", symbolGroup: "indian", symbolFile: "/symbols/india/jhula.svg" },
  { id: "diwan", name: "Diwan", category: "Indian", kind: "furniture", widthFt: 6, heightFt: 3, icon: "🛋️", fill: "#ffedd5", symbolGroup: "indian", symbolFile: "/symbols/india/diwan.svg" },
  { id: "chowki", name: "Chowki", category: "Indian", kind: "furniture", widthFt: 3, heightFt: 3, icon: "🪵", fill: "#fde68a", symbolGroup: "indian", symbolFile: "/symbols/india/chowki.svg" },
  { id: "shoe-rack", name: "Shoe Rack", category: "Living", kind: "furniture", widthFt: 3, heightFt: 1, icon: "👟", fill: "#e7e5e4", symbolGroup: "living", symbolFile: "/symbols/india/shoe-rack.svg" },
  { id: "rug", name: "Rug", category: "Living", kind: "furniture", widthFt: 8, heightFt: 5, icon: "🟫", fill: "#fef3c7", symbolGroup: "living", symbolFile: "/symbols/india/rug.svg" },
  { id: "ac-unit", name: "AC Indoor", category: "Living", kind: "furniture", widthFt: 3, heightFt: 0.75, icon: "❄️", fill: "#e0f2fe", symbolGroup: "living", symbolFile: "/symbols/india/ac.svg" },
  { id: "ottoman", name: "Ottoman", category: "Living", kind: "furniture", widthFt: 2, heightFt: 2, icon: "🪑", fill: "#fed7aa", symbolGroup: "living", symbolFile: "/symbols/india/ottoman.svg" },
  { id: "iron-board", name: "Iron Board", category: "Utility", kind: "furniture", widthFt: 4, heightFt: 1.5, icon: "🧺", fill: "#f8fafc", symbolGroup: "utility", symbolFile: "/symbols/india/iron-board.svg" },
  { id: "loft", name: "Loft / Mezzanine", category: "Structural", kind: "furniture", widthFt: 10, heightFt: 6, icon: "📦", fill: "#d6d3d1", symbolGroup: "structural", symbolFile: "/symbols/india/loft.svg" },
  ...CC0_FURNITURE,
  { id: "door-30", name: "Door 2′6″", category: "Doors", kind: "opening", widthFt: 2.5, heightFt: 0.5, icon: "🚪", openingType: "door", openingStyle: "single", symbolGroup: "doors" },
  { id: "door-36", name: "Door 3′6″", category: "Doors", kind: "opening", widthFt: 3.5, heightFt: 0.5, icon: "🚪", openingType: "door", openingStyle: "single", symbolGroup: "doors" },
  { id: "door-toilet", name: "Toilet Door", category: "Doors", kind: "opening", widthFt: 2.5, heightFt: 0.5, icon: "🚪", openingType: "door", openingStyle: "single", symbolGroup: "doors" },
  { id: "win-bath", name: "Bath Window", category: "Windows", kind: "opening", widthFt: 2, heightFt: 0.4, icon: "🪟", openingType: "window", openingStyle: "ventilator", symbolGroup: "windows" },
  { id: "win-bay", name: "Bay Window", category: "Windows", kind: "opening", widthFt: 6, heightFt: 0.5, icon: "🪟", openingType: "window", openingStyle: "standard", symbolGroup: "windows" },
];

export const CATALOG_CATEGORIES: CatalogCategory[] = [
  "Rooms",
  "Doors",
  "Windows",
  "Living",
  "Bedroom",
  "Kitchen",
  "Bath",
  "Utility",
  "Indian",
  "Structural",
];

export function getCatalogItem(id: string): CatalogItem | undefined {
  return OBJECT_CATALOG.find((c) => c.id === id);
}

export function symbolSrcFor(catalogId: string): string | undefined {
  return SYMBOL_SRC[catalogId] ?? getCatalogItem(catalogId)?.symbolFile;
}

export function parseDragPayload(raw: string): { catalogId: string } | null {
  try {
    const data = JSON.parse(raw) as { catalogId?: string };
    if (data.catalogId && getCatalogItem(data.catalogId)) return { catalogId: data.catalogId };
  } catch {
    if (getCatalogItem(raw)) return { catalogId: raw };
  }
  return null;
}