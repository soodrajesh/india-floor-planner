import type { Room, RoomType } from "./types";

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

export function quadrantFromRoom(room: Room, northAngle: number): string {
  const cx = room.x + room.width / 2;
  const cy = room.y + room.height / 2;
  const angleRad = Math.atan2(cx, -cy) + (northAngle * Math.PI) / 180;
  const deg = ((angleRad * 180) / Math.PI + 360) % 360;
  if (deg >= 45 && deg < 135) return "East";
  if (deg >= 135 && deg < 225) return "South";
  if (deg >= 225 && deg < 315) return "West";
  return "North";
}