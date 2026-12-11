import { PX_PER_FT } from "./constants";
import type { FloorPlan, FurniturePiece, Opening, Wall } from "./types";

const NEAR = 20;

function segmentDistance(px: number, py: number, x1: number, y1: number, x2: number, y2: number) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
  return { dist: Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t)), t };
}

/** Where a point on an old wall should sit after that wall's ends move. */
function followPoint(x: number, y: number, before: Wall[], after: Wall[]) {
  let best = NEAR;
  let next: { x: number; y: number } | null = null;
  for (let i = 0; i < before.length; i++) {
    const oldW = before[i];
    const newW = after[i];
    const hit = segmentDistance(x, y, oldW.x1, oldW.y1, oldW.x2, oldW.y2);
    if (hit.dist > best) continue;
    best = hit.dist;
    const dx = (1 - hit.t) * (newW.x1 - oldW.x1) + hit.t * (newW.x2 - oldW.x2);
    const dy = (1 - hit.t) * (newW.y1 - oldW.y1) + hit.t * (newW.y2 - oldW.y2);
    next = { x: x + dx, y: y + dy };
  }
  return next;
}

function followOpening(opening: Opening, before: Wall[], after: Wall[]): Opening {
  const moved = followPoint(opening.x + opening.width / 2, opening.y, before, after);
  if (!moved) return opening;
  return { ...opening, x: moved.x - opening.width / 2, y: moved.y };
}

function followBox<T extends { x: number; y: number; width: number; height: number }>(box: T, before: Wall[], after: Wall[]): T {
  let x = box.x;
  let y = box.y;
  let width = box.width;
  let height = box.height;
  const left = followPoint(box.x, box.y + box.height / 2, before, after);
  const right = followPoint(box.x + box.width, box.y + box.height / 2, before, after);
  const top = followPoint(box.x + box.width / 2, box.y, before, after);
  const bottom = followPoint(box.x + box.width / 2, box.y + box.height, before, after);
  if (left) {
    const dx = left.x - box.x;
    x += dx;
    width -= dx;
  }
  if (right) width += right.x - (box.x + box.width);
  if (top) {
    const dy = top.y - box.y;
    y += dy;
    height -= dy;
  }
  if (bottom) height += bottom.y - (box.y + box.height);
  width = Math.max(PX_PER_FT, width);
  height = Math.max(PX_PER_FT, height);
  return { ...box, x, y, width, height };
}

export function moveWalls(floor: FloorPlan, walls: Wall[]): FloorPlan {
  return {
    ...floor,
    walls,
    openings: floor.openings.map((opening) => followOpening(opening, floor.walls, walls)),
    furniture: floor.furniture.map((item) => followBox(item, floor.walls, walls)),
    rooms: floor.rooms.map((room) => followBox(room, floor.walls, walls)),
  };
}

/** Change one wall's length from its start. Joined corners on that end stay attached and orthogonal. */
export function resizeWallJoined(floor: FloorPlan, wallId: string, lengthPx: number): FloorPlan {
  const index = floor.walls.findIndex((wall) => wall.id === wallId);
  if (index < 0) return floor;
  const wall = floor.walls[index];
  const dx = wall.x2 - wall.x1;
  const dy = wall.y2 - wall.y1;
  const len = Math.hypot(dx, dy) || 1;
  const length = Math.max(PX_PER_FT / 2, lengthPx);
  const nx = wall.x1 + (dx / len) * length;
  const ny = wall.y1 + (dy / len) * length;
  const vertical = Math.abs(dy) >= Math.abs(dx);
  const oldCoord = vertical ? wall.y2 : wall.x2;
  const delta = vertical ? ny - wall.y2 : nx - wall.x2;
  if (Math.abs(delta) < 0.5) return floor;

  const coords = floor.walls.flatMap((item) => [
    { x: item.x1, y: item.y1 },
    { x: item.x2, y: item.y2 },
  ]);
  const parent = coords.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const union = (a: number, b: number) => {
    const pa = find(a);
    const pb = find(b);
    if (pa !== pb) parent[pa] = pb;
  };
  for (let i = 0; i < coords.length; i++) {
    for (let j = i + 1; j < coords.length; j++) {
      if (Math.hypot(coords[i].x - coords[j].x, coords[i].y - coords[j].y) <= 14) union(i, j);
    }
  }
  for (let i = 0; i < floor.walls.length; i++) {
    if (floor.walls[i].id === wallId) continue;
    union(i * 2, i * 2 + 1);
  }
  const root = find(index * 2 + 1);
  const moved = new Set<number>([index * 2 + 1]);
  for (let i = 0; i < coords.length; i++) {
    if (find(i) !== root) continue;
    const coord = vertical ? coords[i].y : coords[i].x;
    if (Math.abs(coord - oldCoord) <= 14) moved.add(i);
  }

  const walls = floor.walls.map((item, i) => {
    const a = moved.has(i * 2);
    const b = moved.has(i * 2 + 1);
    if (!a && !b) return item;
    if (vertical) return { ...item, y1: item.y1 + (a ? delta : 0), y2: item.y2 + (b ? delta : 0) };
    return { ...item, x1: item.x1 + (a ? delta : 0), x2: item.x2 + (b ? delta : 0) };
  });
  return moveWalls(floor, walls);
}

/** Resize a room from its center and pull walls that sit on the edges that moved. */
export function resizeRoomJoined(
  floor: FloorPlan,
  roomId: string,
  field: "x" | "y" | "width" | "height",
  px: number,
): FloorPlan {
  const room = floor.rooms.find((item) => item.id === roomId);
  if (!room) return floor;
  if (field === "x" || field === "y") {
    return { ...floor, rooms: floor.rooms.map((item) => (item.id === roomId ? { ...item, [field]: px } : item)) };
  }
  const nextSize = Math.max(PX_PER_FT, px);
  const oldSize = field === "width" ? room.width : room.height;
  const delta = nextSize - oldSize;
  if (Math.abs(delta) < 0.5) return floor;
  const half = delta / 2;
  const nextRoom =
    field === "width"
      ? { ...room, width: nextSize, x: room.x - half }
      : { ...room, height: nextSize, y: room.y - half };
  const edges =
    field === "width"
      ? [
          { axis: "x" as const, at: room.x, delta: -half, cross0: room.y, cross1: room.y + room.height },
          { axis: "x" as const, at: room.x + room.width, delta: half, cross0: room.y, cross1: room.y + room.height },
        ]
      : [
          { axis: "y" as const, at: room.y, delta: -half, cross0: room.x, cross1: room.x + room.width },
          { axis: "y" as const, at: room.y + room.height, delta: half, cross0: room.x, cross1: room.x + room.width },
        ];
  const onEdge = (x: number, y: number, edge: (typeof edges)[number]) => {
    const coord = edge.axis === "x" ? x : y;
    const cross = edge.axis === "x" ? y : x;
    return Math.abs(coord - edge.at) <= 14 && cross >= edge.cross0 - 14 && cross <= edge.cross1 + 14;
  };
  const move = (x: number, y: number) => {
    let nx = x;
    let ny = y;
    for (const edge of edges) {
      if (!onEdge(x, y, edge)) continue;
      if (edge.axis === "x") nx += edge.delta;
      else ny += edge.delta;
    }
    return { x: nx, y: ny };
  };
  const walls = floor.walls.map((wall) => {
    const a = move(wall.x1, wall.y1);
    const b = move(wall.x2, wall.y2);
    return { ...wall, x1: a.x, y1: a.y, x2: b.x, y2: b.y };
  });
  const moved = moveWalls({ ...floor, rooms: floor.rooms.map((item) => (item.id === roomId ? nextRoom : item)) }, walls);
  return {
    ...moved,
    rooms: moved.rooms.map((item) => (item.id === roomId ? nextRoom : item)),
  };
}

export function resizeFurnitureBox(
  floor: FloorPlan,
  id: string,
  field: "x" | "y" | "width" | "height",
  px: number,
): FloorPlan {
  const piece = floor.furniture.find((item) => item.id === id);
  if (!piece) return floor;
  let next: FurniturePiece = piece;
  if (field === "x") next = { ...piece, x: px };
  else if (field === "y") next = { ...piece, y: px };
  else if (field === "width") {
    const width = Math.max(PX_PER_FT, px);
    next = { ...piece, width, x: piece.x + (piece.width - width) / 2 };
  } else {
    const height = Math.max(PX_PER_FT, px);
    next = { ...piece, height, y: piece.y + (piece.height - height) / 2 };
  }
  return { ...floor, furniture: floor.furniture.map((item) => (item.id === id ? next : item)) };
}
