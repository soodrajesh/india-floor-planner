import type { Room, RoomType } from "@/lib/types";

export interface VastuTip {
  roomType: RoomType;
  ideal: string;
  notes: string;
}

export const VASTU_TIPS: VastuTip[] = [
  { roomType: "pooja", ideal: "North-east (Ishanya)", notes: "Keep pooja elevated; avoid under stairs or shared wall with toilet." },
  { roomType: "master-bedroom", ideal: "South-west", notes: "Head while sleeping towards south or east is commonly preferred." },
  { roomType: "kitchen", ideal: "South-east (Agni)", notes: "Cooktop faces east; avoid north-east kitchen if possible." },
  { roomType: "living", ideal: "North, east, or north-east", notes: "Main entrance visibility and morning light are valued." },
  { roomType: "study", ideal: "East or north", notes: "Face east or north while studying." },
  { roomType: "bathroom", ideal: "North-west or west", notes: "Avoid centre (brahmasthan) and north-east for toilets." },
  { roomType: "toilet", ideal: "North-west or west", notes: "Separate WC from pooja and kitchen when planning." },
  { roomType: "store", ideal: "South-west or south", notes: "Heavy storage in south/south-west can balance energy." },
  { roomType: "balcony", ideal: "East or north", notes: "Open sit-outs on east/north bring light; check society bye-laws." },
];

export function getVastuForRoom(type: RoomType): VastuTip | undefined {
  return VASTU_TIPS.find((t) => t.roomType === type);
}

export type Compass = "N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW";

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
