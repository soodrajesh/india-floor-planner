import { PX_PER_FT } from "./constants";
import { moveWalls } from "./joinedResize";
import type { FloorPlan, Wall } from "./types";

const GRID = PX_PER_FT;
/** Walls within this many degrees of horizontal or vertical become exactly straight. */
const AXIS_TOL = 10;
/** Edges this close share one line, so a row of symbols lines up. */
const LINE_TOL = PX_PER_FT * 0.5;

function snapGrid(value: number) {
  return Math.round(value / GRID) * GRID;
}

function snapAngle(degrees: number) {
  const nearest = Math.round(degrees / 90) * 90;
  const delta = ((((degrees - nearest) % 360) + 540) % 360) - 180;
  if (Math.abs(delta) > 15) return ((degrees % 360) + 360) % 360;
  return ((nearest % 360) + 360) % 360;
}

function segmentDistance(px: number, py: number, x1: number, y1: number, x2: number, y2: number) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
  return { dist: Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t)), t };
}

/** Snap each endpoint to the foot grid, keep joined corners together, then force near-axis walls flat. */
function straightenWalls(walls: Wall[]): Wall[] {
  const count = walls.length * 2;
  const parent = Array.from({ length: count }, (_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const unite = (a: number, b: number) => {
    const pa = find(a);
    const pb = find(b);
    if (pa !== pb) parent[pa] = pb;
  };
  const pt = (wall: Wall, end: 0 | 1) => (end === 0 ? { x: wall.x1, y: wall.y1 } : { x: wall.x2, y: wall.y2 });
  for (let a = 0; a < count; a++) {
    for (let b = a + 1; b < count; b++) {
      const pa = pt(walls[Math.floor(a / 2)], (a % 2) as 0 | 1);
      const pb = pt(walls[Math.floor(b / 2)], (b % 2) as 0 | 1);
      if (Math.hypot(pa.x - pb.x, pa.y - pb.y) <= 18) unite(a, b);
    }
  }
  const groups = new Map<number, number[]>();
  for (let i = 0; i < count; i++) {
    const root = find(i);
    groups.set(root, [...(groups.get(root) ?? []), i]);
  }
  const placed = new Map<number, { x: number; y: number }>();
  for (const [root, members] of groups) {
    const xs = members.map((i) => pt(walls[Math.floor(i / 2)], (i % 2) as 0 | 1).x);
    const ys = members.map((i) => pt(walls[Math.floor(i / 2)], (i % 2) as 0 | 1).y);
    placed.set(root, {
      x: snapGrid(xs.reduce((s, v) => s + v, 0) / xs.length),
      y: snapGrid(ys.reduce((s, v) => s + v, 0) / ys.length),
    });
  }
  const lockX = new Set<number>();
  const lockY = new Set<number>();
  for (let index = 0; index < walls.length; index++) {
    const a = placed.get(find(index * 2))!;
    const b = placed.get(find(index * 2 + 1))!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    if (Math.hypot(dx, dy) < 1) continue;
    const deg = Math.abs((Math.atan2(dy, dx) * 180) / Math.PI) % 180;
    const toH = Math.min(deg, 180 - deg);
    const toV = Math.abs(deg - 90);
    const roots = [find(index * 2), find(index * 2 + 1)];
    if (toH <= AXIS_TOL && toH <= toV) {
      const locked = roots.map((root) => (lockY.has(root) ? placed.get(root)!.y : null)).find((value) => value != null);
      const y = locked ?? snapGrid((a.y + b.y) / 2);
      for (const root of roots) {
        placed.get(root)!.y = y;
        lockY.add(root);
      }
    } else if (toV <= AXIS_TOL) {
      const locked = roots.map((root) => (lockX.has(root) ? placed.get(root)!.x : null)).find((value) => value != null);
      const x = locked ?? snapGrid((a.x + b.x) / 2);
      for (const root of roots) {
        placed.get(root)!.x = x;
        lockX.add(root);
      }
    }
  }
  return walls.map((wall, index) => {
    const a = placed.get(find(index * 2))!;
    const b = placed.get(find(index * 2 + 1))!;
    return { ...wall, x1: a.x, y1: a.y, x2: b.x, y2: b.y };
  });
}

/** Values within half a foot share one grid line. A chain of distant objects stays apart. */
function shareLines(values: number[]) {
  const order = values.map((value, index) => ({ value, index })).sort((a, b) => a.value - b.value);
  const out = values.slice();
  let start = 0;
  for (let k = 1; k <= order.length; k++) {
    const span = k < order.length ? order[k].value - order[start].value : Infinity;
    if (span > LINE_TOL) {
      const group = order.slice(start, k);
      const mid = group[Math.floor((group.length - 1) / 2)].value;
      const line = snapGrid(mid);
      for (const item of group) out[item.index] = line;
      start = k;
    }
  }
  return out;
}

function seatOpenings(floor: FloorPlan): FloorPlan {
  return {
    ...floor,
    openings: floor.openings.map((opening) => {
      const cx = opening.x + opening.width / 2;
      const cy = opening.y;
      let best = 28;
      let next = { ...opening, rotation: snapAngle(opening.rotation) };
      for (const wall of floor.walls) {
        const hit = segmentDistance(cx, cy, wall.x1, wall.y1, wall.x2, wall.y2);
        if (hit.dist > best) continue;
        best = hit.dist;
        const x = wall.x1 + (wall.x2 - wall.x1) * hit.t;
        const y = wall.y1 + (wall.y2 - wall.y1) * hit.t;
        const ang = (Math.atan2(wall.y2 - wall.y1, wall.x2 - wall.x1) * 180) / Math.PI;
        next = { ...opening, x: x - opening.width / 2, y, rotation: (ang + 360) % 360 };
      }
      return next;
    }),
  };
}

/** Pull the active floor onto straight horizontal and vertical lines. */
export function straightenFloor(floor: FloorPlan): FloorPlan {
  const walls = straightenWalls(floor.walls);
  const moved = moveWalls(floor, walls);
  const furnitureX = shareLines(moved.furniture.map((item) => item.x));
  const furnitureY = shareLines(moved.furniture.map((item) => item.y));
  const seated = seatOpenings({
    ...moved,
    furniture: moved.furniture.map((item, index) => ({
      ...item,
      x: furnitureX[index],
      y: furnitureY[index],
      rotation: snapAngle(item.rotation),
    })),
    rooms: moved.rooms.map((room) => ({
      ...room,
      x: snapGrid(room.x),
      y: snapGrid(room.y),
      width: Math.max(GRID, snapGrid(room.width)),
      height: Math.max(GRID, snapGrid(room.height)),
      rotation: snapAngle(room.rotation),
    })),
    measures: moved.measures.map((line) => ({
      ...line,
      x1: snapGrid(line.x1),
      y1: snapGrid(line.y1),
      x2: snapGrid(line.x2),
      y2: snapGrid(line.y2),
    })),
  });
  return seated;
}
