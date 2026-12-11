import { boxesOverlap, segmentHitsBox } from "./hit";
import type { FloorPlan, Selection } from "@/lib/types";

/** Everything on the floor that a marquee rectangle (plan coordinates) touches. */
export function itemsInBox(floor: FloorPlan, x: number, y: number, width: number, height: number): Selection[] {
  const hits: Selection[] = [];
  for (const room of floor.rooms) {
    if (boxesOverlap(x, y, width, height, room.x, room.y, room.width, room.height)) hits.push({ kind: "room", id: room.id });
  }
  for (const item of floor.furniture) {
    if (boxesOverlap(x, y, width, height, item.x, item.y, item.width, item.height)) hits.push({ kind: "furniture", id: item.id });
  }
  for (const opening of floor.openings) {
    if (boxesOverlap(x, y, width, height, opening.x, opening.y - 10, opening.width, 20)) hits.push({ kind: "opening", id: opening.id });
  }
  for (const wall of floor.walls) {
    if (segmentHitsBox(wall.x1, wall.y1, wall.x2, wall.y2, x, y, width, height)) hits.push({ kind: "wall", id: wall.id });
  }
  for (const line of floor.measures) {
    if (segmentHitsBox(line.x1, line.y1, line.x2, line.y2, x, y, width, height)) hits.push({ kind: "measure", id: line.id });
  }
  return hits;
}
