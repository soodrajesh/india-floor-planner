import type { FloorPlan, Room, RoomType } from "@/lib/types";

export type Compass = "N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW";

export interface VastuTip {
  roomType: RoomType;
  /** Compass sides that count as ideal for the report. */
  zones: Compass[];
  ideal: string;
  notes: string;
}

export const VASTU_TIPS: VastuTip[] = [
  { roomType: "pooja", zones: ["NE"], ideal: "North-east (Ishanya)", notes: "Keep pooja elevated; avoid under stairs or shared wall with toilet." },
  { roomType: "master-bedroom", zones: ["SW"], ideal: "South-west", notes: "Head while sleeping towards south or east is commonly preferred." },
  { roomType: "kitchen", zones: ["SE"], ideal: "South-east (Agni)", notes: "Cooktop faces east; avoid north-east kitchen if possible." },
  { roomType: "living", zones: ["N", "E", "NE"], ideal: "North, east, or north-east", notes: "Main entrance visibility and morning light are valued." },
  { roomType: "study", zones: ["E", "N", "NE"], ideal: "East or north", notes: "Face east or north while studying." },
  { roomType: "bathroom", zones: ["NW", "W"], ideal: "North-west or west", notes: "Avoid centre (brahmasthan) and north-east for toilets." },
  { roomType: "toilet", zones: ["NW", "W"], ideal: "North-west or west", notes: "Separate WC from pooja and kitchen when planning." },
  { roomType: "store", zones: ["SW", "S"], ideal: "South-west or south", notes: "Heavy storage in south/south-west can balance energy." },
  { roomType: "staircase", zones: ["S", "W", "SW"], ideal: "South, west or south-west", notes: "Avoid the north-east corner; steps commonly rise towards the north or east." },
  { roomType: "parking", zones: ["NW", "SE"], ideal: "North-west or south-east", notes: "Vehicles are commonly placed in the north-west or south-east of the plot." },
  { roomType: "balcony", zones: ["E", "N", "NE"], ideal: "East or north", notes: "Open sit-outs on east/north bring light; check society bye-laws." },
];

export function getVastuForRoom(type: RoomType): VastuTip | undefined {
  return VASTU_TIPS.find((t) => t.roomType === type);
}

const COMPASS: Compass[] = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

/** Centre of the bounding box of all rooms, the reference point for "which side of the home". */
export function planCentre(rooms: Room[]): { x: number; y: number } {
  if (!rooms.length) return { x: 0, y: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of rooms) {
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.width);
    maxY = Math.max(maxY, r.y + r.height);
  }
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
}

/**
 * Which side of the home a room sits on, as an 8-point compass direction.
 * `northAngle` is degrees clockwise from screen-up to geographic north.
 */
export function roomDirection(room: Room, centre: { x: number; y: number }, northAngle: number): Compass | null {
  const dx = room.x + room.width / 2 - centre.x;
  const dy = room.y + room.height / 2 - centre.y;
  if (Math.hypot(dx, dy) < 1) return null;
  const screenBearing = (Math.atan2(dx, -dy) * 180) / Math.PI;
  const bearing = (((screenBearing - northAngle) % 360) + 360) % 360;
  return COMPASS[Math.round(bearing / 45) % 8];
}

export const COMPASS_NAMES: Record<Compass, string> = {
  N: "North",
  NE: "North-east",
  E: "East",
  SE: "South-east",
  S: "South",
  SW: "South-west",
  W: "West",
  NW: "North-west",
};

export interface VastuFinding {
  roomId: string;
  roomName: string;
  roomType: RoomType;
  direction: Compass | null;
  ideal: string;
  ok: boolean;
}

export interface VastuReport {
  findings: VastuFinding[];
  /** Entrance door direction, when a main door is drawn. */
  entrance: { direction: Compass | null; ok: boolean } | null;
  /** Percent of checked items that sit in an ideal zone, or null when nothing could be checked. */
  score: number | null;
}

const ENTRANCE_IDEAL: Compass[] = ["N", "NE", "E"];

/** Check each room with a Vastu rule against the side of the home it sits on, and the main entrance. */
export function vastuReport(floor: FloorPlan, northAngle: number): VastuReport {
  const centre = planCentre(floor.rooms);
  const findings: VastuFinding[] = [];
  for (const room of floor.rooms) {
    const tip = getVastuForRoom(room.type);
    if (!tip) continue;
    const direction = roomDirection(room, centre, northAngle);
    findings.push({
      roomId: room.id,
      roomName: room.name,
      roomType: room.type,
      direction,
      ideal: tip.ideal,
      ok: direction !== null && tip.zones.includes(direction),
    });
  }
  const gate = floor.openings.find((o) => o.style === "main-gate");
  let entrance: VastuReport["entrance"] = null;
  if (gate && floor.rooms.length) {
    const asRoom = { x: gate.x, y: gate.y, width: gate.width, height: 0 } as Room;
    const direction = roomDirection(asRoom, centre, northAngle);
    entrance = { direction, ok: direction !== null && ENTRANCE_IDEAL.includes(direction) };
  }
  const checked = findings.length + (entrance ? 1 : 0);
  const passed = findings.filter((f) => f.ok).length + (entrance?.ok ? 1 : 0);
  return { findings, entrance, score: checked ? Math.round((passed / checked) * 100) : null };
}
