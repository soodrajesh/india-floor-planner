import { PX_PER_FT } from "@/lib/constants";
import { newId } from "@/lib/id";
import { PROJECT_SCHEMA_VERSION, type FloorPlan, type Project, type Room } from "@/lib/types";

function room(
  type: Room["type"],
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
): Room {
  return {
    id: newId(),
    type,
    name,
    x: x * PX_PER_FT,
    y: y * PX_PER_FT,
    width: w * PX_PER_FT,
    height: h * PX_PER_FT,
    rotation: 0,
  };
}

export interface LayoutTemplate {
  id: string;
  name: string;
  description: string;
  carpetSqFt: number;
  rooms: Room[];
}

export function buildTemplate(
  id: string,
  name: string,
  description: string,
  defs: Array<Parameters<typeof room>>,
  carpetSqFt: number,
): LayoutTemplate {
  return {
    id,
    name,
    description,
    carpetSqFt,
    rooms: defs.map((d) => room(...d)),
  };
}

export const INDIAN_TEMPLATES: LayoutTemplate[] = [
  buildTemplate(
    "1bhk-compact",
    "1 BHK — Compact (~550 sq ft)",
    "Typical urban 1BHK with combined hall-kitchen passage.",
    [
      ["foyer", "Foyer", 0, 0, 5, 4],
      ["living", "Living", 0, 4, 12, 11],
      ["kitchen", "Kitchen", 12, 4, 9, 8],
      ["bedroom", "Bedroom", 0, 15, 11, 10],
      ["bathroom", "Bathroom", 11, 15, 5, 5],
      ["balcony", "Balcony", 0, 25, 12, 3],
    ],
    550,
  ),
  buildTemplate(
    "2bhk-standard",
    "2 BHK — Standard (~950 sq ft)",
    "Common 2BHK with foyer, two toilets, and utility.",
    [
      ["foyer", "Foyer", 0, 0, 6, 5],
      ["living", "Living", 0, 5, 14, 12],
      ["dining", "Dining", 14, 5, 8, 8],
      ["kitchen", "Kitchen", 22, 5, 8, 8],
      ["utility", "Utility", 22, 13, 4, 4],
      ["bedroom", "Bedroom 2", 0, 17, 10, 10],
      ["master-bedroom", "Master", 10, 17, 12, 11],
      ["bathroom", "Bath (Common)", 0, 27, 5, 5],
      ["toilet", "Attached WC", 22, 17, 4, 4],
      ["balcony", "Balcony", 10, 28, 10, 3],
    ],
    950,
  ),
  buildTemplate(
    "3bhk-family",
    "3 BHK — Family (~1250 sq ft)",
    "Family layout with pooja niche and study.",
    [
      ["foyer", "Foyer", 0, 0, 7, 5],
      ["living", "Living", 0, 5, 16, 12],
      ["dining", "Dining", 16, 5, 9, 9],
      ["kitchen", "Kitchen", 25, 5, 9, 9],
      ["pooja", "Pooja", 25, 14, 5, 4],
      ["study", "Study", 16, 14, 9, 7],
      ["bedroom", "Bedroom 2", 0, 17, 10, 10],
      ["bedroom", "Bedroom 3", 10, 17, 10, 10],
      ["master-bedroom", "Master", 20, 17, 12, 11],
      ["bathroom", "Common Bath", 0, 27, 6, 5],
      ["toilet", "Master WC", 32, 17, 4, 4],
      ["balcony", "Balcony", 20, 28, 12, 3],
    ],
    1250,
  ),
];

function enrichStarterLayout(floor: FloorPlan): FloorPlan {
  const rooms = floor.rooms;
  const openings = rooms.flatMap((room) => {
    if (room.type === "balcony" || room.type === "utility") return [];
    return [
      {
        id: newId(),
        catalogId: room.type === "foyer" ? "door-main-gate" : "door-single",
        type: "door" as const,
        style: room.type === "foyer" ? "main-gate" : "single",
        label: room.type === "foyer" ? "Main Door" : "Door",
        x: room.x + room.width / 2 - 36,
        y: room.y + room.height - 4,
        width: room.type === "foyer" ? 10 * PX_PER_FT : 3 * PX_PER_FT,
        rotation: 0,
      },
      {
        id: newId(),
        catalogId: "win-standard",
        type: "window" as const,
        style: "standard",
        label: "Window",
        x: room.x + room.width - 52,
        y: room.y + 8,
        width: 4 * PX_PER_FT,
        rotation: 90,
      },
    ];
  });

  const furniture = rooms.flatMap((room) => {
    const cx = room.x + room.width / 2;
    const cy = room.y + room.height / 2;
    const mk = (catalogId: string, name: string, w: number, h: number, x: number, y: number, fill?: string) => ({
      id: newId(),
      catalogId,
      name,
      x,
      y,
      width: w * PX_PER_FT,
      height: h * PX_PER_FT,
      rotation: 0,
      fill,
    });
    if (room.type === "living") {
      return [mk("sofa-3", "3-Seater Sofa", 7, 3, cx - 84, cy + 12, "#ffedd5")];
    }
    if (room.type === "bedroom" || room.type === "master-bedroom") {
      return [
        mk("bed-queen", "Queen Bed", 5, 6.5, room.x + 24, room.y + 24, "#fce7f3"),
        mk("wardrobe", "Wardrobe", 7, 2, room.x + room.width - 7 * PX_PER_FT - 12, room.y + 12, "#fae8ff"),
      ];
    }
    if (room.type === "kitchen") {
      return [mk("kitchen-counter", "Kitchen Counter", 8, 2, room.x + 12, room.y + 12, "#ffedd5")];
    }
    if (room.type === "bathroom") {
      return [mk("toilet-set", "WC + Basin", 3, 4, room.x + 12, room.y + 12, "#e0f2fe")];
    }
    if (room.type === "pooja") {
      return [mk("mandir-unit", "Mandir", 4, 2, room.x + 12, room.y + 12, "#fde68a")];
    }
    return [];
  });

  return { ...floor, rooms, openings, furniture, walls: [], measures: [] };
}

export function applyTemplateToFloor(floor: FloorPlan, templateId: string): FloorPlan {
  const t = INDIAN_TEMPLATES.find((x) => x.id === templateId);
  if (!t) return floor;
  return enrichStarterLayout({
    ...floor,
    rooms: t.rooms.map((r) => ({ ...r, id: newId() })),
    walls: [],
    openings: [],
    furniture: [],
    measures: [],
  });
}

export function createDefaultProject(): Project {
  const floorId = newId();
  return {
    id: newId(),
    schemaVersion: PROJECT_SCHEMA_VERSION,
    name: "My Home Plan",
    unit: "ft",
    northAngle: 0,
    showVastu: false,
    showGrid: true,
    snapToGrid: true,
    snapToObjects: true,
    activeFloorId: floorId,
    updatedAt: new Date().toISOString(),
    floors: [
      {
        id: floorId,
        name: "Ground Floor",
        level: 0,
        rooms: [],
        walls: [],
        openings: [],
        furniture: [],
        measures: [],
      },
    ],
  };
}