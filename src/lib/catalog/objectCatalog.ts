import type { RoomType } from "@/lib/types";
import { CC0_FURNITURE, SYMBOL_SRC } from "@/lib/catalog/cc0Symbols";
import { WIRING_CATALOG } from "@/lib/electrical/points";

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
  // Added: Indian household and common items
  { id: "gas-cylinder", name: "Gas Cylinder", category: "Kitchen", kind: "furniture", widthFt: 1.25, heightFt: 1.25, icon: "", fill: "#fecaca", symbolGroup: "kitchen", symbolFile: "/symbols/india/gas-cylinder.svg" },
  { id: "dish-rack", name: "Dish Rack", category: "Kitchen", kind: "furniture", widthFt: 2, heightFt: 1.5, icon: "", fill: "#f1f5f9", symbolGroup: "kitchen", symbolFile: "/symbols/india/dish-rack.svg" },
  { id: "water-tank", name: "Water Tank", category: "Utility", kind: "furniture", widthFt: 4, heightFt: 4, icon: "", fill: "#bfdbfe", symbolGroup: "utility", symbolFile: "/symbols/india/water-tank.svg" },
  { id: "inverter", name: "Inverter / UPS", category: "Utility", kind: "furniture", widthFt: 1.5, heightFt: 1, icon: "", fill: "#e5e7eb", symbolGroup: "utility", symbolFile: "/symbols/india/inverter.svg" },
  { id: "scooter", name: "Scooter", category: "Utility", kind: "furniture", widthFt: 5.5, heightFt: 2, icon: "", fill: "#e5e7eb", symbolGroup: "garage", symbolFile: "/symbols/india/scooter.svg" },
  { id: "tulsi", name: "Tulsi Planter", category: "Indian", kind: "furniture", widthFt: 1.5, heightFt: 1.5, icon: "", fill: "#bbf7d0", symbolGroup: "indian", symbolFile: "/symbols/india/tulsi.svg" },
  { id: "pooja-stand", name: "Pooja Stand", category: "Indian", kind: "furniture", widthFt: 2.5, heightFt: 2.5, icon: "", fill: "#fde68a", symbolGroup: "indian", symbolFile: "/symbols/india/pooja-stand.svg" },
  { id: "floor-cushions", name: "Floor Cushions", category: "Indian", kind: "furniture", widthFt: 6, heightFt: 2, icon: "", fill: "#fde68a", symbolGroup: "indian", symbolFile: "/symbols/india/floor-cushions.svg" },
  { id: "swing-chair", name: "Swing Chair", category: "Living", kind: "furniture", widthFt: 3, heightFt: 3, icon: "", fill: "#fef3c7", symbolGroup: "living", symbolFile: "/symbols/india/swing-chair.svg" },
  { id: "bean-bag", name: "Bean Bag", category: "Living", kind: "furniture", widthFt: 2.5, heightFt: 2.5, icon: "", fill: "#fed7aa", symbolGroup: "living", symbolFile: "/symbols/india/bean-bag.svg" },
  { id: "floor-mattress", name: "Floor Mattress", category: "Bedroom", kind: "furniture", widthFt: 6, heightFt: 3.5, icon: "", fill: "#fce7f3", symbolGroup: "beds", symbolFile: "/symbols/india/floor-mattress.svg" },
  { id: "washbasin-pedestal", name: "Pedestal Basin", category: "Bath", kind: "furniture", widthFt: 1.7, heightFt: 1.5, icon: "", fill: "#f8fafc", symbolGroup: "bath", symbolFile: "/symbols/india/washbasin-pedestal.svg" },
  { id: "pedestal-fan", name: "Pedestal Fan", category: "Living", kind: "furniture", widthFt: 1.3, heightFt: 1.3, icon: "", fill: "#f3f4f6", symbolGroup: "living", symbolFile: "/symbols/india/pedestal-fan.svg" },
  { id: "study-table-l", name: "L-Shaped Study Table", category: "Living", kind: "furniture", widthFt: 5, heightFt: 4, icon: "", fill: "#fef3c7", symbolGroup: "office", symbolFile: "/symbols/india/study-table-l.svg" },
  { id: "yoga-mat", name: "Yoga Mat", category: "Living", kind: "furniture", widthFt: 6, heightFt: 2, icon: "", fill: "#c7d2fe", symbolGroup: "living", symbolFile: "/symbols/india/yoga-mat.svg" },
  // Symbols already drawn for templates, now placeable from the palette
  { id: "bed-single", name: "Single Bed", category: "Bedroom", kind: "furniture", widthFt: 3.25, heightFt: 6.5, icon: "", fill: "#f8fafc", symbolGroup: "beds" },
  { id: "bed-double", name: "Double Bed", category: "Bedroom", kind: "furniture", widthFt: 4.5, heightFt: 6.5, icon: "", fill: "#f8fafc", symbolGroup: "beds" },
  { id: "bed-bunk", name: "Bunk Bed", category: "Bedroom", kind: "furniture", widthFt: 3.5, heightFt: 6.5, icon: "", fill: "#f8fafc", symbolGroup: "beds" },
  { id: "bed-crib", name: "Baby Cot", category: "Bedroom", kind: "furniture", widthFt: 2.25, heightFt: 4, icon: "", fill: "#f8fafc", symbolGroup: "beds" },
  { id: "bed-day", name: "Day Bed", category: "Bedroom", kind: "furniture", widthFt: 3, heightFt: 6.5, icon: "", fill: "#f8fafc", symbolGroup: "beds" },
  { id: "chest", name: "Chest of Drawers", category: "Bedroom", kind: "furniture", widthFt: 3, heightFt: 1.5, icon: "", fill: "#f8fafc", symbolGroup: "beds" },
  { id: "dressing", name: "Dressing Table", category: "Bedroom", kind: "furniture", widthFt: 3.5, heightFt: 1.5, icon: "", fill: "#f8fafc", symbolGroup: "beds" },
  { id: "sofa-2", name: "2-Seater Sofa", category: "Living", kind: "furniture", widthFt: 5, heightFt: 3, icon: "", fill: "#f8fafc", symbolGroup: "living" },
  { id: "sofa-3", name: "3-Seater Sofa", category: "Living", kind: "furniture", widthFt: 7, heightFt: 3, icon: "", fill: "#f8fafc", symbolGroup: "living" },
  { id: "tv-unit", name: "TV Unit", category: "Living", kind: "furniture", widthFt: 6, heightFt: 1.5, icon: "", fill: "#f8fafc", symbolGroup: "living" },
  { id: "console", name: "Console Table", category: "Living", kind: "furniture", widthFt: 3, heightFt: 1, icon: "", fill: "#f8fafc", symbolGroup: "living" },
  { id: "crockery", name: "Crockery Unit", category: "Living", kind: "furniture", widthFt: 5, heightFt: 1.5, icon: "", fill: "#f8fafc", symbolGroup: "dining" },
  { id: "dining-4", name: "4-Seater Dining", category: "Living", kind: "furniture", widthFt: 3.5, heightFt: 3.5, icon: "", fill: "#f8fafc", symbolGroup: "dining" },
  { id: "dining-6", name: "6-Seater Dining", category: "Living", kind: "furniture", widthFt: 6, heightFt: 3.5, icon: "", fill: "#f8fafc", symbolGroup: "dining" },
  { id: "dining-8", name: "8-Seater Dining", category: "Living", kind: "furniture", widthFt: 8, heightFt: 3.5, icon: "", fill: "#f8fafc", symbolGroup: "dining" },
  { id: "fridge", name: "Refrigerator (Double Door)", category: "Kitchen", kind: "furniture", widthFt: 2.5, heightFt: 2.5, icon: "", fill: "#f8fafc", symbolGroup: "kitchen" },
  { id: "stove", name: "Gas Hob", category: "Kitchen", kind: "furniture", widthFt: 2.5, heightFt: 2, icon: "", fill: "#f8fafc", symbolGroup: "kitchen" },
  { id: "chimney", name: "Chimney", category: "Kitchen", kind: "furniture", widthFt: 3, heightFt: 1.5, icon: "", fill: "#f8fafc", symbolGroup: "kitchen" },
  { id: "microwave", name: "Microwave", category: "Kitchen", kind: "furniture", widthFt: 2, heightFt: 1.5, icon: "", fill: "#f8fafc", symbolGroup: "kitchen" },
  { id: "sink-kitchen", name: "Kitchen Sink", category: "Kitchen", kind: "furniture", widthFt: 2.5, heightFt: 2, icon: "", fill: "#f8fafc", symbolGroup: "kitchen" },
  { id: "kitchen-counter", name: "Kitchen Counter", category: "Kitchen", kind: "furniture", widthFt: 8, heightFt: 2, icon: "", fill: "#f8fafc", symbolGroup: "kitchen" },
  { id: "tall-unit", name: "Tall Unit", category: "Kitchen", kind: "furniture", widthFt: 2, heightFt: 2, icon: "", fill: "#f8fafc", symbolGroup: "kitchen" },
  { id: "pantry", name: "Pantry Unit", category: "Kitchen", kind: "furniture", widthFt: 2, heightFt: 2, icon: "", fill: "#f8fafc", symbolGroup: "kitchen" },
  { id: "washing", name: "Washing Machine", category: "Utility", kind: "furniture", widthFt: 2, heightFt: 2, icon: "", fill: "#f8fafc", symbolGroup: "utility" },
  { id: "washer-dryer", name: "Dryer", category: "Utility", kind: "furniture", widthFt: 2, heightFt: 2, icon: "", fill: "#f8fafc", symbolGroup: "utility" },
  { id: "utility-sink", name: "Utility Sink", category: "Utility", kind: "furniture", widthFt: 2, heightFt: 1.5, icon: "", fill: "#f8fafc", symbolGroup: "utility" },
  { id: "wc", name: "Western WC", category: "Bath", kind: "furniture", widthFt: 2.5, heightFt: 1.5, icon: "", fill: "#f8fafc", symbolGroup: "bath" },
  { id: "basin", name: "Wash Basin", category: "Bath", kind: "furniture", widthFt: 2, heightFt: 1.5, icon: "", fill: "#f8fafc", symbolGroup: "bath" },
  { id: "study-desk", name: "Study Desk", category: "Living", kind: "furniture", widthFt: 4, heightFt: 2, icon: "", fill: "#f8fafc", symbolGroup: "office" },
  { id: "filing", name: "Filing Cabinet", category: "Living", kind: "furniture", widthFt: 1.5, heightFt: 2, icon: "", fill: "#f8fafc", symbolGroup: "office" },
  { id: "conference", name: "Round Meeting Table", category: "Living", kind: "furniture", widthFt: 4, heightFt: 4, icon: "", fill: "#f8fafc", symbolGroup: "office" },
  { id: "column", name: "Column", category: "Structural", kind: "furniture", widthFt: 1, heightFt: 1, icon: "", fill: "#f8fafc", symbolGroup: "structural" },
  // Modern and popular additions: staircases, modular kitchens, home theatre, work-from-home, smart and green utilities
  { id: "stair-dogleg", name: "Staircase (Dog-leg 8′×10′)", category: "Structural", kind: "furniture", widthFt: 8, heightFt: 10, icon: "", fill: "#f5f5f4", symbolGroup: "structural", symbolFile: "/symbols/india/stair-dogleg.svg" },
  { id: "stair-straight", name: "Staircase (Straight)", category: "Structural", kind: "furniture", widthFt: 3.5, heightFt: 10, icon: "", fill: "#f5f5f4", symbolGroup: "structural", symbolFile: "/symbols/india/stair-straight.svg" },
  { id: "stair-spiral", name: "Spiral Staircase", category: "Structural", kind: "furniture", widthFt: 5, heightFt: 5, icon: "", fill: "#f5f5f4", symbolGroup: "structural", symbolFile: "/symbols/india/stair-spiral.svg" },
  { id: "kitchen-L", name: "Modular Kitchen (L-shape)", category: "Kitchen", kind: "furniture", widthFt: 9, heightFt: 9, icon: "", fill: "#f1f5f9", symbolGroup: "kitchen", symbolFile: "/symbols/india/kitchen-L.svg" },
  { id: "kitchen-island-modern", name: "Kitchen Island", category: "Kitchen", kind: "furniture", widthFt: 6, heightFt: 3, icon: "", fill: "#f1f5f9", symbolGroup: "kitchen", symbolFile: "/symbols/india/kitchen-island.svg" },
  { id: "breakfast-counter", name: "Breakfast Counter + Stools", category: "Kitchen", kind: "furniture", widthFt: 6, heightFt: 3, icon: "", fill: "#f1f5f9", symbolGroup: "kitchen", symbolFile: "/symbols/india/breakfast-counter.svg" },
  { id: "built-in-oven", name: "Built-in Oven", category: "Kitchen", kind: "furniture", widthFt: 2, heightFt: 2, icon: "", fill: "#e5e7eb", symbolGroup: "kitchen", symbolFile: "/symbols/india/built-in-oven.svg" },
  { id: "induction-hob", name: "Induction Hob", category: "Kitchen", kind: "furniture", widthFt: 2.5, heightFt: 2, icon: "", fill: "#1f2937", symbolGroup: "kitchen", symbolFile: "/symbols/india/induction-hob.svg" },
  { id: "dish-rack-2", name: "Dish Rack", category: "Kitchen", kind: "furniture", widthFt: 2, heightFt: 1.5, icon: "", fill: "#f1f5f9", symbolGroup: "kitchen", symbolFile: "/symbols/india/dish-rack.svg" },
  { id: "recliner-set", name: "Home Theatre Recliners (3)", category: "Living", kind: "furniture", widthFt: 9, heightFt: 3.5, icon: "", fill: "#fed7aa", symbolGroup: "living", symbolFile: "/symbols/india/recliner-set.svg" },
  { id: "tv-wall-unit", name: "TV Wall Unit", category: "Living", kind: "furniture", widthFt: 9, heightFt: 1.5, icon: "", fill: "#f1f5f9", symbolGroup: "living", symbolFile: "/symbols/india/tv-wall-unit.svg" },
  { id: "bar-unit", name: "Bar / Crockery Counter", category: "Living", kind: "furniture", widthFt: 5, heightFt: 1.8, icon: "", fill: "#e7e5e4", symbolGroup: "dining", symbolFile: "/symbols/india/bar-unit.svg" },
  { id: "sofa-U", name: "U-shaped Sectional Sofa", category: "Living", kind: "furniture", widthFt: 9, heightFt: 9, icon: "", fill: "#fed7aa", symbolGroup: "living", symbolFile: "/symbols/india/sofa-U.svg" },
  { id: "bookshelf-wall", name: "Wall Bookshelf", category: "Living", kind: "furniture", widthFt: 7, heightFt: 1, icon: "", fill: "#fef3c7", symbolGroup: "living", symbolFile: "/symbols/india/bookshelf-wall.svg" },
  { id: "floor-lamp", name: "Floor Lamp", category: "Living", kind: "furniture", widthFt: 1, heightFt: 1, icon: "", fill: "#fef9c3", symbolGroup: "lighting", symbolFile: "/symbols/india/floor-lamp.svg" },
  { id: "large-planter", name: "Large Indoor Planter", category: "Living", kind: "furniture", widthFt: 2.5, heightFt: 2.5, icon: "", fill: "#bbf7d0", symbolGroup: "decor", symbolFile: "/symbols/india/large-planter.svg" },
  { id: "air-purifier", name: "Air Purifier", category: "Living", kind: "furniture", widthFt: 1.5, heightFt: 1.5, icon: "", fill: "#f3f4f6", symbolGroup: "living", symbolFile: "/symbols/india/air-purifier.svg" },
  { id: "bed-king-bench", name: "King Bed with Bench", category: "Bedroom", kind: "furniture", widthFt: 7, heightFt: 7.5, icon: "", fill: "#fce7f3", symbolGroup: "beds", symbolFile: "/symbols/india/bed-king-bench.svg" },
  { id: "walk-in-wardrobe", name: "Walk-in Wardrobe", category: "Bedroom", kind: "furniture", widthFt: 7, heightFt: 6, icon: "", fill: "#fdf2f8", symbolGroup: "beds", symbolFile: "/symbols/india/walk-in-wardrobe.svg" },
  { id: "wfh-desk", name: "Work-from-home Desk", category: "Living", kind: "furniture", widthFt: 5, heightFt: 2.5, icon: "", fill: "#fef3c7", symbolGroup: "office", symbolFile: "/symbols/india/wfh-desk.svg" },
  { id: "standing-desk", name: "Standing Desk", category: "Living", kind: "furniture", widthFt: 4.5, heightFt: 2, icon: "", fill: "#e0f2fe", symbolGroup: "office", symbolFile: "/symbols/india/standing-desk.svg" },
  { id: "study-nook", name: "Study Nook / Window Seat", category: "Living", kind: "furniture", widthFt: 5, heightFt: 2.5, icon: "", fill: "#fef3c7", symbolGroup: "office", symbolFile: "/symbols/india/study-nook.svg" },
  { id: "treadmill", name: "Treadmill", category: "Living", kind: "furniture", widthFt: 2.8, heightFt: 6, icon: "", fill: "#e5e7eb", symbolGroup: "living", symbolFile: "/symbols/india/treadmill.svg" },
  { id: "wall-hung-wc", name: "Wall-hung WC", category: "Bath", kind: "furniture", widthFt: 1.5, heightFt: 2.3, icon: "", fill: "#e5e7eb", symbolGroup: "bath", symbolFile: "/symbols/india/wall-hung-wc.svg" },
  { id: "rain-shower", name: "Rain Shower Zone", category: "Bath", kind: "furniture", widthFt: 3.3, heightFt: 3.3, icon: "", fill: "#e0f2fe", symbolGroup: "bath", symbolFile: "/symbols/india/rain-shower.svg" },
  { id: "freestanding-tub", name: "Freestanding Bathtub", category: "Bath", kind: "furniture", widthFt: 5.5, heightFt: 2.8, icon: "", fill: "#ffffff", symbolGroup: "bath", symbolFile: "/symbols/india/freestanding-tub.svg" },
  { id: "double-vanity", name: "Double Vanity", category: "Bath", kind: "furniture", widthFt: 5, heightFt: 1.8, icon: "", fill: "#f1f5f9", symbolGroup: "bath", symbolFile: "/symbols/india/double-vanity.svg" },
  { id: "washer-dryer-stack", name: "Washer-Dryer Stack", category: "Utility", kind: "furniture", widthFt: 2.3, heightFt: 2.3, icon: "", fill: "#e5e7eb", symbolGroup: "utility", symbolFile: "/symbols/india/washer-dryer-stack.svg" },
  { id: "ev-charger", name: "EV Charger (wall)", category: "Utility", kind: "furniture", widthFt: 1.2, heightFt: 0.6, icon: "", fill: "#86efac", symbolGroup: "garage", symbolFile: "/symbols/india/ev-charger.svg" },
  { id: "solar-water-heater", name: "Solar Water Heater", category: "Utility", kind: "furniture", widthFt: 4, heightFt: 6, icon: "", fill: "#dbeafe", symbolGroup: "utility", symbolFile: "/symbols/india/solar-water-heater.svg" },
  { id: "solar-panel-array", name: "Solar Panel Array", category: "Utility", kind: "furniture", widthFt: 8, heightFt: 10, icon: "", fill: "#1e3a8a", symbolGroup: "utility", symbolFile: "/symbols/india/solar-panel-array.svg" },
  { id: "rainwater-tank", name: "Rainwater Harvesting Tank", category: "Utility", kind: "furniture", widthFt: 3.5, heightFt: 3.5, icon: "", fill: "#bae6fd", symbolGroup: "utility", symbolFile: "/symbols/india/rainwater-tank.svg" },
  { id: "smart-home-panel", name: "Smart Home Panel", category: "Utility", kind: "furniture", widthFt: 1, heightFt: 0.5, icon: "", fill: "#1f2937", symbolGroup: "utility", symbolFile: "/symbols/india/smart-home-panel.svg" },
  { id: "pooja-wall-unit", name: "Pooja Wall Unit", category: "Indian", kind: "furniture", widthFt: 4, heightFt: 1.3, icon: "", fill: "#fde68a", symbolGroup: "indian", symbolFile: "/symbols/india/pooja-wall-unit.svg" },
  { id: "tulsi-vrindavan", name: "Tulsi Vrindavan", category: "Indian", kind: "furniture", widthFt: 2.3, heightFt: 2.3, icon: "", fill: "#fde68a", symbolGroup: "indian", symbolFile: "/symbols/india/tulsi-vrindavan.svg" },
  { id: "rangoli", name: "Rangoli Area", category: "Indian", kind: "furniture", widthFt: 3.5, heightFt: 3.5, icon: "", fill: "#fecaca", symbolGroup: "indian", symbolFile: "/symbols/india/rangoli.svg" },
  { id: "foyer-console", name: "Foyer Console + Mirror", category: "Indian", kind: "furniture", widthFt: 3.5, heightFt: 1.2, icon: "", fill: "#e7e5e4", symbolGroup: "living", symbolFile: "/symbols/india/foyer-console.svg" },
  { id: "shoe-bench", name: "Shoe Bench", category: "Indian", kind: "furniture", widthFt: 4, heightFt: 1.5, icon: "", fill: "#d6d3d1", symbolGroup: "indian", symbolFile: "/symbols/india/shoe-bench.svg" },
  { id: "balcony-bistro", name: "Balcony Bistro Set", category: "Living", kind: "furniture", widthFt: 3.5, heightFt: 3.5, icon: "", fill: "#fef3c7", symbolGroup: "outdoor", symbolFile: "/symbols/india/balcony-bistro.svg" },
  { id: "balcony-planters", name: "Balcony Planter Box", category: "Living", kind: "furniture", widthFt: 6, heightFt: 1, icon: "", fill: "#d9f99d", symbolGroup: "outdoor", symbolFile: "/symbols/india/balcony-planters.svg" },
  { id: "outdoor-sofa", name: "Outdoor Sofa", category: "Living", kind: "furniture", widthFt: 7, heightFt: 3, icon: "", fill: "#bbf7d0", symbolGroup: "outdoor", symbolFile: "/symbols/india/outdoor-sofa.svg" },
  { id: "gazebo", name: "Gazebo", category: "Living", kind: "furniture", widthFt: 10, heightFt: 10, icon: "", fill: "#fef3c7", symbolGroup: "outdoor", symbolFile: "/symbols/india/gazebo.svg" },
  { id: "plunge-pool", name: "Plunge Pool", category: "Living", kind: "furniture", widthFt: 8, heightFt: 12, icon: "", fill: "#bae6fd", symbolGroup: "outdoor", symbolFile: "/symbols/india/plunge-pool.svg" },
  ...CC0_FURNITURE,
  ...WIRING_CATALOG,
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
