import { PX_PER_FT } from "@/lib/constants";
import { rotatePoint } from "@/lib/geometry/transform";
import { translateItems } from "@/lib/store/selectionOps";
import type { FloorPlan, Selection } from "@/lib/types";

/** Top-left of what a floor's walls and rooms cover, in plan pixels. Null when the floor has neither. */
export function floorOrigin(floor: FloorPlan): { x: number; y: number } | null {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const r of floor.rooms) {
    const c = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    for (const p of [{ x: r.x, y: r.y }, { x: r.x + r.width, y: r.y }, { x: r.x + r.width, y: r.y + r.height }, { x: r.x, y: r.y + r.height }]) {
      const q = rotatePoint(p, c, r.rotation);
      xs.push(q.x);
      ys.push(q.y);
    }
  }
  for (const w of floor.walls) {
    xs.push(w.x1, w.x2);
    ys.push(w.y1, w.y2);
  }
  return xs.length ? { x: Math.min(...xs), y: Math.min(...ys) } : null;
}

const HALF_FT = PX_PER_FT / 2;
const snap = (v: number) => Math.round(v / HALF_FT) * HALF_FT;

/** How far each floor's top-left sits from the reference floor's, in whole half-feet. Floors with nothing drawn are skipped. */
export function floorShifts(floors: FloorPlan[], refId: string): Map<string, { dx: number; dy: number }> {
  const out = new Map<string, { dx: number; dy: number }>();
  const ref = floors.find((f) => f.id === refId);
  const o = ref ? floorOrigin(ref) : null;
  if (!ref || !o) return out;
  for (const f of floors) {
    if (f.id === refId) continue;
    const p = floorOrigin(f);
    if (!p) continue;
    const dx = snap(o.x - p.x);
    const dy = snap(o.y - p.y);
    if (dx || dy) out.set(f.id, { dx, dy });
  }
  return out;
}

/** Move every floor so its top-left lines up with the reference floor's. Returns the floors and how many moved. */
export function alignFloors(floors: FloorPlan[], refId: string): { floors: FloorPlan[]; moved: number } {
  const shifts = floorShifts(floors, refId);
  const all = (f: FloorPlan): Selection[] => [
    ...f.rooms.map((i) => ({ kind: "room" as const, id: i.id })),
    ...f.walls.map((i) => ({ kind: "wall" as const, id: i.id })),
    ...f.openings.map((i) => ({ kind: "opening" as const, id: i.id })),
    ...f.furniture.map((i) => ({ kind: "furniture" as const, id: i.id })),
    ...f.measures.map((i) => ({ kind: "measure" as const, id: i.id })),
  ];
  return {
    floors: floors.map((f) => {
      const s = shifts.get(f.id);
      return s ? translateItems(f, all(f), s.dx, s.dy) : f;
    }),
    moved: shifts.size,
  };
}
