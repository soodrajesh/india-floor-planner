import { floorPoints } from "./inventory";
import type { PointKind } from "./points";
import type { FloorPlan } from "@/lib/types";

/** Points a switch board in the same room switches on and off. */
const SWITCHED: PointKind[] = ["light", "fan", "wall-light", "exhaust"];

export interface ControlLine {
  /** x1, y1, bend x, bend y, x2, y2 in plan pixels. A curve through three points reads as a control line, not a wall. */
  points: [number, number, number, number, number, number];
  roomId: string;
}

/**
 * The dotted arcs an electrical drawing uses to show which switch board controls which light or fan.
 * Each light, fan, wall light and exhaust fan joins the nearest switch board in its own room.
 * Derived from the points, never stored, so it follows every move and edit.
 */
export function controlLines(floor: FloorPlan): ControlLine[] {
  const points = floorPoints(floor);
  const lines: ControlLine[] = [];
  const centre = (p: { piece: { x: number; y: number; width: number; height: number } }) => ({ x: p.piece.x + p.piece.width / 2, y: p.piece.y + p.piece.height / 2 });
  for (const room of floor.rooms) {
    const boards = points.filter((p) => p.roomId === room.id && p.kind === "switchboard").map(centre);
    if (!boards.length) continue;
    points
      .filter((p) => p.roomId === room.id && SWITCHED.includes(p.kind))
      .forEach((p, i) => {
        const to = centre(p);
        const from = boards.reduce((best, b) => (Math.hypot(b.x - to.x, b.y - to.y) < Math.hypot(best.x - to.x, best.y - to.y) ? b : best));
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const len = Math.hypot(dx, dy);
        if (len < 4) return;
        // Bend sideways, alternating, so lines to neighbouring points do not lie on top of each other.
        const bend = (i % 2 ? 1 : -1) * 0.18 * len;
        lines.push({ roomId: room.id, points: [from.x, from.y, (from.x + to.x) / 2 - (dy / len) * bend, (from.y + to.y) / 2 + (dx / len) * bend, to.x, to.y] });
      });
  }
  return lines;
}
