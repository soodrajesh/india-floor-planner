import type { RoomPreset, RoomType } from "@/lib/types";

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
  { type: "parking", label: "Car Porch / Parking", defaultName: "Car Porch", widthFt: 10, heightFt: 16, color: "#e5e7eb" },
  { type: "staircase", label: "Staircase", defaultName: "Staircase", widthFt: 8, heightFt: 10, color: "#e7e5e4" },
  { type: "terrace", label: "Open Terrace", defaultName: "Terrace", widthFt: 20, heightFt: 15, color: "#dcfce7" },
  { type: "dress", label: "Dress / Walk-in Wardrobe", defaultName: "Dress", widthFt: 6, heightFt: 6, color: "#fae8ff" },
  { type: "other", label: "Other", defaultName: "Room", widthFt: 10, heightFt: 10, color: "#f8fafc" },
];

export const ROOM_TYPE_LABEL = Object.fromEntries(ROOM_PRESETS.map((p) => [p.type, p.label])) as Record<RoomType, string>;

export const ROOM_TYPES = new Set<RoomType>(ROOM_PRESETS.map((p) => p.type));

/** Zoom limits shared by the wheel, the slider, the menu and the zoom buttons. */
export const MIN_ZOOM = 0.2;
export const MAX_ZOOM = 3;

/** Initial pan offset of the page, in screen pixels. */
export const DEFAULT_STAGE_POS = { x: 36, y: 28 } as const;

/** Smallest box edge, in pixels, that resize handles and nudging allow. */
export const MIN_BOX_PX = 12;

/** Undo steps kept in memory. */
export const HISTORY_LIMIT = 50;
