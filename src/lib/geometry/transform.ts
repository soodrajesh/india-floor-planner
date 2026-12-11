import { translateItems } from "@/lib/store/selectionOps";
import type { FloorPlan, Selection } from "@/lib/types";

export interface Point {
  x: number;
  y: number;
}

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type AlignMode = "left" | "center" | "right" | "top" | "middle" | "bottom";

const rad = (deg: number) => (deg * Math.PI) / 180;
const wrap = (deg: number) => ((deg % 360) + 360) % 360;

export function rotatePoint(p: Point, center: Point, deg: number): Point {
  const cos = Math.cos(rad(deg));
  const sin = Math.sin(rad(deg));
  const dx = p.x - center.x;
  const dy = p.y - center.y;
  return { x: center.x + dx * cos - dy * sin, y: center.y + dx * sin + dy * cos };
}

export function allItems(floor: FloorPlan): Selection[] {
  return [
    ...floor.rooms.map((r) => ({ kind: "room" as const, id: r.id })),
    ...floor.walls.map((r) => ({ kind: "wall" as const, id: r.id })),
    ...floor.openings.map((r) => ({ kind: "opening" as const, id: r.id })),
    ...floor.furniture.map((r) => ({ kind: "furniture" as const, id: r.id })),
    ...floor.measures.map((r) => ({ kind: "measure" as const, id: r.id })),
  ];
}

function boxCorners(b: { x: number; y: number; width: number; height: number; rotation: number }): Point[] {
  const c = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  return [
    { x: b.x, y: b.y },
    { x: b.x + b.width, y: b.y },
    { x: b.x + b.width, y: b.y + b.height },
    { x: b.x, y: b.y + b.height },
  ].map((p) => rotatePoint(p, c, b.rotation));
}

function openingEnds(o: { x: number; y: number; width: number; rotation: number }): Point[] {
  const c = { x: o.x + o.width / 2, y: o.y };
  const half = o.width / 2;
  return [
    rotatePoint({ x: c.x - half, y: c.y }, c, o.rotation),
    rotatePoint({ x: c.x + half, y: c.y }, c, o.rotation),
  ];
}

/** Outline points of an item in plan coordinates, after its own rotation. */
export function itemPoints(floor: FloorPlan, item: Selection): Point[] {
  switch (item.kind) {
    case "room": {
      const r = floor.rooms.find((x) => x.id === item.id);
      return r ? boxCorners(r) : [];
    }
    case "furniture": {
      const r = floor.furniture.find((x) => x.id === item.id);
      return r ? boxCorners(r) : [];
    }
    case "opening": {
      const r = floor.openings.find((x) => x.id === item.id);
      return r ? openingEnds(r) : [];
    }
    case "wall": {
      const r = floor.walls.find((x) => x.id === item.id);
      return r ? [{ x: r.x1, y: r.y1 }, { x: r.x2, y: r.y2 }] : [];
    }
    case "measure": {
      const r = floor.measures.find((x) => x.id === item.id);
      return r ? [{ x: r.x1, y: r.y1 }, { x: r.x2, y: r.y2 }] : [];
    }
  }
}

export function selectionBounds(floor: FloorPlan, items: Selection[]): Bounds | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const item of items) {
    for (const p of itemPoints(floor, item)) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
  }
  if (!Number.isFinite(minX)) return null;
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/** Rotate items clockwise by `deg` about `pivot` (default: centre of their bounds), as one rigid group. */
export function rotateItems(floor: FloorPlan, items: Selection[], deg: number, pivot?: Point): FloorPlan {
  const bounds = selectionBounds(floor, items);
  if (!bounds || !deg) return floor;
  const c = pivot ?? { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  const ids = (kind: Selection["kind"]) => new Set(items.filter((i) => i.kind === kind).map((i) => i.id));
  const rooms = ids("room");
  const furniture = ids("furniture");
  const openings = ids("opening");
  const walls = ids("wall");
  const measures = ids("measure");

  const turnBox = <T extends { x: number; y: number; width: number; height: number; rotation: number }>(b: T): T => {
    const nc = rotatePoint({ x: b.x + b.width / 2, y: b.y + b.height / 2 }, c, deg);
    return { ...b, x: nc.x - b.width / 2, y: nc.y - b.height / 2, rotation: wrap(b.rotation + deg) };
  };
  const turnLine = <T extends { x1: number; y1: number; x2: number; y2: number }>(l: T): T => {
    const a = rotatePoint({ x: l.x1, y: l.y1 }, c, deg);
    const b = rotatePoint({ x: l.x2, y: l.y2 }, c, deg);
    return { ...l, x1: a.x, y1: a.y, x2: b.x, y2: b.y };
  };
  return {
    ...floor,
    rooms: floor.rooms.map((r) => (rooms.has(r.id) ? turnBox(r) : r)),
    furniture: floor.furniture.map((r) => (furniture.has(r.id) ? turnBox(r) : r)),
    openings: floor.openings.map((o) => {
      if (!openings.has(o.id)) return o;
      const nc = rotatePoint({ x: o.x + o.width / 2, y: o.y }, c, deg);
      return { ...o, x: nc.x - o.width / 2, y: nc.y, rotation: wrap(o.rotation + deg) };
    }),
    walls: floor.walls.map((w) => (walls.has(w.id) ? turnLine(w) : w)),
    measures: floor.measures.map((m) => (measures.has(m.id) ? turnLine(m) : m)),
  };
}

/** Line each item's edge or centre up with the group's bounds. */
export function alignItems(floor: FloorPlan, items: Selection[], mode: AlignMode): FloorPlan {
  const group = selectionBounds(floor, items);
  if (!group || items.length < 2) return floor;
  let next = floor;
  for (const item of items) {
    const b = selectionBounds(floor, [item]);
    if (!b) continue;
    let dx = 0;
    let dy = 0;
    if (mode === "left") dx = group.x - b.x;
    else if (mode === "right") dx = group.x + group.width - (b.x + b.width);
    else if (mode === "center") dx = group.x + group.width / 2 - (b.x + b.width / 2);
    else if (mode === "top") dy = group.y - b.y;
    else if (mode === "bottom") dy = group.y + group.height - (b.y + b.height);
    else dy = group.y + group.height / 2 - (b.y + b.height / 2);
    if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) next = translateItems(next, [item], dx, dy);
  }
  return next;
}

/** Space three or more items evenly between the outermost two, along one axis. */
export function distributeItems(floor: FloorPlan, items: Selection[], axis: "x" | "y"): FloorPlan {
  if (items.length < 3) return floor;
  const entries = items
    .map((item) => ({ item, b: selectionBounds(floor, [item]) }))
    .filter((e): e is { item: Selection; b: Bounds } => e.b !== null);
  if (entries.length < 3) return floor;
  const pos = (b: Bounds) => (axis === "x" ? b.x : b.y);
  const len = (b: Bounds) => (axis === "x" ? b.width : b.height);
  entries.sort((a, b) => pos(a.b) + len(a.b) / 2 - (pos(b.b) + len(b.b) / 2));
  const first = entries[0].b;
  const last = entries[entries.length - 1].b;
  const span = pos(last) + len(last) - pos(first);
  const gap = (span - entries.reduce((sum, e) => sum + len(e.b), 0)) / (entries.length - 1);
  let next = floor;
  let cursor = pos(first);
  for (const { item, b } of entries) {
    const delta = cursor - pos(b);
    if (Math.abs(delta) > 0.01) next = translateItems(next, [item], axis === "x" ? delta : 0, axis === "y" ? delta : 0);
    cursor += len(b) + gap;
  }
  return next;
}
