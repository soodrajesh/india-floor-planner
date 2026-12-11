import type { FloorPlan } from "./types";

export function getFloorBounds(floor: FloorPlan) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const r of floor.rooms) {
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.width);
    maxY = Math.max(maxY, r.y + r.height);
  }

  if (!floor.rooms.length) {
    return { minX: 0, minY: 0, maxX: 800, maxY: 600, width: 800, height: 600 };
  }

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

export function computeFitView(
  floor: FloorPlan,
  viewportW: number,
  viewportH: number,
  padding = 48,
): { scale: number; x: number; y: number } {
  const b = getFloorBounds(floor);
  const scaleX = (viewportW - padding * 2) / b.width;
  const scaleY = (viewportH - padding * 2) / b.height;
  const scale = Math.min(Math.max(0.35, Math.min(scaleX, scaleY)), 1.25);
  const x = padding - b.minX * scale;
  const y = padding - b.minY * scale;
  return { scale, x, y };
}