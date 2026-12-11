import type { FurnitureCatalogItem, RoomPreset, RoomType } from "./types";

/** Canvas pixels per foot at scale 1 */
export const PX_PER_FT = 24;

export const GRID_FT = 1;

export const ROOM_PRESETS: RoomPreset[] = [
  { type: "living", label: "Living / Hall", defaultName: "Living Room", widthFt: 14, heightFt: 12, color: "#dbeafe" },
  { type: "bedroom", label: "Bedroom", defaultName: "Bedroom", widthFt: 11, heightFt: 10, color: "#fce7f3" },
  { type: "master-bedroom", label: "Master Bedroom", defaultName: "Master Bedroom", widthFt: 13, heightFt: 12, color: "#fae8ff" },
  { type: "kitchen", label: "Kitchen", defaultName: "Kitchen", widthFt: 10, heightFt: 8, color: "#ffedd5" },
  { type: "dining", label: "Dining", defaultName: "Dining", widthFt: 10, heightFt: 9, color: "#fef3c7" },
  { type: "bathroom", label: "Bathroom", defaultName: "Bathroom", widthFt: 6, heightFt: 5, color: "#cffafe" },
  { type: "toilet", label: "WC / Toilet", defaultName: "Toilet", widthFt: 4, heightFt: 4, color: "#e0f2fe" },
  { type: "pooja", label: "Pooja Room", defaultName: "Pooja", widthFt: 5, heightFt: 5, color: "#fef9c3" },
  { type: "balcony", label: "Balcony / Sit-out", defaultName: "Balcony", widthFt: 12, heightFt: 4, color: "#dcfce7" },
  { type: "utility", label: "Utility", defaultName: "Utility", widthFt: 5, heightFt: 4, color: "#f1f5f9" },
  { type: "study", label: "Study", defaultName: "Study", widthFt: 9, heightFt: 8, color: "#ede9fe" },
  { type: "store", label: "Store Room", defaultName: "Store", widthFt: 6, heightFt: 6, color: "#e7e5e4" },
  { type: "foyer", label: "Foyer / Entrance", defaultName: "Foyer", widthFt: 6, heightFt: 5, color: "#f5f5f4" },
  { type: "other", label: "Other", defaultName: "Room", widthFt: 10, heightFt: 10, color: "#f8fafc" },
];

export const ROOM_TYPE_LABELS: Record<RoomType, string> = Object.fromEntries(
  ROOM_PRESETS.map((p) => [p.type, p.label]),
) as Record<RoomType, string>;

export const FURNITURE_CATALOG: FurnitureCatalogItem[] = [
  { id: "sofa-3", name: "3-Seater Sofa", category: "Living", widthFt: 7, heightFt: 3, emoji: "🛋️" },
  { id: "tv-unit", name: "TV Unit", category: "Living", widthFt: 6, heightFt: 1.5, emoji: "📺" },
  { id: "dining-6", name: "6-Seater Dining", category: "Dining", widthFt: 6, heightFt: 3.5, emoji: "🍽️" },
  { id: "bed-queen", name: "Queen Bed", category: "Bedroom", widthFt: 5, heightFt: 6.5, emoji: "🛏️" },
  { id: "wardrobe", name: "Sliding Wardrobe", category: "Bedroom", widthFt: 7, heightFt: 2, emoji: "🚪" },
  { id: "study-desk", name: "Study Desk", category: "Study", widthFt: 4, heightFt: 2, emoji: "🖥️" },
  { id: "kitchen-counter", name: "Kitchen Counter (L)", category: "Kitchen", widthFt: 8, heightFt: 2, emoji: "🍳" },
  { id: "fridge", name: "Refrigerator", category: "Kitchen", widthFt: 2.5, heightFt: 2.5, emoji: "🧊" },
  { id: "washing", name: "Washing Machine", category: "Utility", widthFt: 2, heightFt: 2, emoji: "🧺" },
  { id: "pooja-shelf", name: "Pooja Shelf", category: "Pooja", widthFt: 3, heightFt: 1, emoji: "🪔" },
  { id: "toilet-set", name: "WC + Basin", category: "Bathroom", widthFt: 3, heightFt: 4, emoji: "🚿" },
];

export const TOOL_HINTS: Record<string, string> = {
  select: "Select, drag, and resize items",
  room: "Click canvas to place a room (use presets on the left)",
  wall: "Click start and end points to draw a wall",
  door: "Click to place a door",
  window: "Click to place a window",
  furniture: "Pick furniture from the library, then click to place",
  measure: "Click two points to measure distance",
  pan: "Drag to pan the canvas",
};