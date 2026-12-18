import { MAX_ZOOM, MIN_ZOOM } from "@/lib/constants";
import type { FloorPlan } from "@/lib/types";

const FALLBACK = { minX: 0, minY: 0, maxX: 800, maxY: 600, width: 800, height: 600 };

/** Bounding box of everything drawn on the floor. */
export function getFloorBounds(floor: FloorPlan) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const grow = (x: number, y: number, w = 0, h = 0) => {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x + w);
    maxY = Math.max(maxY, y + h);
  };
  for (const r of floor.rooms) grow(r.x, r.y, r.width, r.height);
  for (const f of floor.furniture) grow(f.x, f.y, f.width, f.height);
  for (const o of floor.openings) grow(o.x, o.y, o.width, 0);
  for (const w of floor.walls) {
    grow(w.x1, w.y1);
    grow(w.x2, w.y2);
  }
  if (!Number.isFinite(minX)) return FALLBACK;
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

/** Scale and offset that centre the floor in a viewport. Never zooms in past 125%, nor out past the app's minimum zoom (small screens need to go far out). */
export function computeFitView(
  floor: FloorPlan,
  viewportW: number,
  viewportH: number,
  padding = 48,
): { scale: number; x: number; y: number } {
  const b = getFloorBounds(floor);
  // keep the margin in proportion on small screens, where 48 px per side would eat a third of the height
  padding = Math.min(padding, Math.min(viewportW, viewportH) * 0.08);
  const scaleX = (viewportW - padding * 2) / Math.max(b.width, 1);
  const scaleY = (viewportH - padding * 2) / Math.max(b.height, 1);
  const scale = Math.min(Math.max(MIN_ZOOM, Math.min(scaleX, scaleY)), 1.25, MAX_ZOOM);
  const x = (viewportW - b.width * scale) / 2 - b.minX * scale;
  const y = (viewportH - b.height * scale) / 2 - b.minY * scale;
  return { scale, x, y };
}
