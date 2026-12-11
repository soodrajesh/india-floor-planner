import { snapPx } from "@/lib/units";
import type { Wall } from "@/lib/types";

/** Snap a point onto the nearest wall endpoint within `radius` px, so new walls join cleanly. */
export function nearestWallPoint(x: number, y: number, walls: Wall[], radius = 20) {
  let bestX = x;
  let bestY = y;
  let best = radius;
  for (const wall of walls) {
    for (const point of [
      { x: wall.x1, y: wall.y1 },
      { x: wall.x2, y: wall.y2 },
    ]) {
      const distance = Math.hypot(point.x - x, point.y - y);
      if (distance <= best) {
        best = distance;
        bestX = point.x;
        bestY = point.y;
      }
    }
  }
  return { x: bestX, y: bestY };
}

/** End point of a wall drawn from (x1, y1): locked to the dominant axis. */
export function orthogonalWallEnd(x1: number, y1: number, x: number, y: number, snap: boolean) {
  let x2 = snapPx(x, snap);
  let y2 = snapPx(y, snap);
  if (Math.abs(x2 - x1) >= Math.abs(y2 - y1)) y2 = y1;
  else x2 = x1;
  return { x: x2, y: y2 };
}

export function wallDirection(wall: Wall): number {
  return (Math.atan2(wall.y2 - wall.y1, wall.x2 - wall.x1) * 180) / Math.PI;
}

/** Rotate a wall about its midpoint by `delta` degrees. */
export function rotateWallBy(wall: Wall, delta: number) {
  const cx = (wall.x1 + wall.x2) / 2;
  const cy = (wall.y1 + wall.y2) / 2;
  const rad = (delta * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const turn = (x: number, y: number) => ({
    x: cx + (x - cx) * cos - (y - cy) * sin,
    y: cy + (x - cx) * sin + (y - cy) * cos,
  });
  const start = turn(wall.x1, wall.y1);
  const end = turn(wall.x2, wall.y2);
  return { x1: start.x, y1: start.y, x2: end.x, y2: end.y };
}

export function rotateWallTo(wall: Wall, degrees: number) {
  return rotateWallBy(wall, degrees - wallDirection(wall));
}
