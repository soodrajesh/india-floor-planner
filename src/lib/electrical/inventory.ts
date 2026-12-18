import { rotatePoint, type Point } from "@/lib/geometry/transform";
import { pointKindOf, type PointKind } from "./points";
import type { FloorPlan, FurniturePiece, Room } from "@/lib/types";

/** Is the point inside the room, allowing for the room's rotation? */
export function pointInRoom(room: Room, p: Point, slack = 0): boolean {
  const c = { x: room.x + room.width / 2, y: room.y + room.height / 2 };
  const q = rotatePoint(p, c, -room.rotation);
  return q.x >= room.x - slack && q.x <= room.x + room.width + slack && q.y >= room.y - slack && q.y <= room.y + room.height + slack;
}

export const centreOf = (p: FurniturePiece): Point => ({ x: p.x + p.width / 2, y: p.y + p.height / 2 });

export interface FloorPoint {
  piece: FurniturePiece;
  kind: PointKind;
  roomId: string | null;
}

/** Electrical points on a floor, each with its kind and the room it sits in (null when outside every room). */
export function floorPoints(floor: FloorPlan): FloorPoint[] {
  const out: FloorPoint[] = [];
  for (const piece of floor.furniture) {
    const kind = pointKindOf(piece.catalogId);
    if (!kind) continue;
    const c = centreOf(piece);
    // Smallest containing room wins, so a point in a pooja nook inside a hall counts for the nook.
    const room = floor.rooms.filter((r) => pointInRoom(r, c)).sort((a, b) => a.width * a.height - b.width * b.height)[0];
    out.push({ piece, kind, roomId: room?.id ?? null });
  }
  return out;
}
