import { allItems, selectionBounds, type Bounds } from "./transform";
import type { FloorPlan, Selection } from "@/lib/types";

export interface Guide {
  axis: "x" | "y";
  /** Plan coordinate of the line on its axis. */
  at: number;
  from: number;
  to: number;
}

/** Bounds of everything not being dragged. Compute once when a drag starts. */
export function guideTargets(floor: FloorPlan, moving: Selection[]): Bounds[] {
  const key = new Set(moving.map((m) => `${m.kind}:${m.id}`));
  const out: Bounds[] = [];
  for (const item of allItems(floor)) {
    if (key.has(`${item.kind}:${item.id}`)) continue;
    const b = selectionBounds(floor, [item]);
    if (b) out.push(b);
  }
  return out;
}

const edges = (b: Bounds, axis: "x" | "y") =>
  axis === "x" ? [b.x, b.x + b.width / 2, b.x + b.width] : [b.y, b.y + b.height / 2, b.y + b.height];

/**
 * Where a dragged box should sit so its edges or centre line up with other items.
 * `box` is the box at its dragged position; the result is the extra offset to apply, plus the guide lines to draw.
 */
export function computeGuides(box: Bounds, targets: Bounds[], threshold: number): { dx: number; dy: number; guides: Guide[] } {
  const adjust = { x: 0, y: 0 };
  for (const axis of ["x", "y"] as const) {
    let best = threshold + 1;
    const mine = edges(box, axis);
    for (const t of targets) {
      for (const a of mine) {
        for (const b of edges(t, axis)) {
          if (Math.abs(b - a) < Math.abs(best)) best = b - a;
        }
      }
    }
    if (Math.abs(best) <= threshold) adjust[axis] = best;
  }
  const moved: Bounds = { ...box, x: box.x + adjust.x, y: box.y + adjust.y };
  const guides: Guide[] = [];
  for (const axis of ["x", "y"] as const) {
    const mine = edges(moved, axis);
    const other = axis === "x" ? "y" : "x";
    for (const t of targets) {
      for (const b of edges(t, axis)) {
        if (!mine.some((a) => Math.abs(a - b) < 0.5)) continue;
        const spanA = other === "x" ? [moved.x, moved.x + moved.width] : [moved.y, moved.y + moved.height];
        const spanB = other === "x" ? [t.x, t.x + t.width] : [t.y, t.y + t.height];
        guides.push({ axis, at: b, from: Math.min(spanA[0], spanB[0]) - 16, to: Math.max(spanA[1], spanB[1]) + 16 });
      }
    }
  }
  return { dx: adjust.x, dy: adjust.y, guides: guides.slice(0, 8) };
}
