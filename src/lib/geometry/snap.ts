import { itemPoints, type Point } from "./transform";
import { snapPx } from "@/lib/units";
import type { FloorPlan } from "@/lib/types";

/** Corners and end points that drawing tools can lock onto. */
export function planSnapPoints(floor: FloorPlan): Point[] {
  const points: Point[] = [];
  for (const wall of floor.walls) {
    points.push({ x: wall.x1, y: wall.y1 }, { x: wall.x2, y: wall.y2 });
  }
  for (const room of floor.rooms) points.push(...itemPoints(floor, { kind: "room", id: room.id }));
  return points;
}

export function nearestPlanPoint(x: number, y: number, floor: FloorPlan, radius = 14): Point | null {
  let best: Point | null = null;
  let bestDistance = radius;
  for (const p of planSnapPoints(floor)) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d <= bestDistance) {
      bestDistance = d;
      best = p;
    }
  }
  return best;
}

/** A drawing point: lock onto a nearby corner when object snap is on, otherwise to the grid when grid snap is on. */
export function snapDrawPoint(x: number, y: number, floor: FloorPlan, options: { grid: boolean; objects: boolean }): Point {
  if (options.objects) {
    const hit = nearestPlanPoint(x, y, floor);
    if (hit) return hit;
  }
  return { x: snapPx(x, options.grid), y: snapPx(y, options.grid) };
}
