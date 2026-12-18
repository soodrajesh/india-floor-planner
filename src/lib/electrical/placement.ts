import { newId } from "@/lib/id";
import { PX_PER_FT } from "@/lib/constants";
import { rotatePoint, type Point } from "@/lib/geometry/transform";
import { floorPoints, pointInRoom } from "./inventory";
import { POINT_BY_KIND, pointKindOf, type PointKind } from "./points";
import type { FloorPlan, FurniturePiece, Opening, Room } from "@/lib/types";

const ft = (n: number) => n * PX_PER_FT;
/** Room walls are drawn 8 px thick, centred on the room edge. */
const WALL_HALF = 4;
const STEP = ft(0.5);

type Wall = "top" | "right" | "bottom" | "left";
const WALLS: Wall[] = ["top", "right", "bottom", "left"];
const ROT: Record<Wall, number> = { top: 0, right: 90, bottom: 180, left: 270 };

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const hits = (a: Box, b: Box, pad = 0) => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;
const gap = (a: Box, b: Box) => {
  const dx = Math.max(0, Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w)));
  const dy = Math.max(0, Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h)));
  return Math.hypot(dx, dy);
};

/** Furniture that a wall point must never sit behind or inside: tall units, beds, wet fixtures, stairs. */
const HARD_BLOCK = /wardrobe|bookshelf|tall-cab|pantry|stair|walk-in|shower|bathtub|tub|wc|toilet|loft|hutch|crockery|mandir|dresser|chest|bed-|bunk|cot|vehicle|car$|^car/;
/** Counter-height kitchen items: sockets are fitted above these, so overlap in plan is expected. */
const COUNTER = /base-cab|sink|range|induction|oven|dishwasher|island|corner-base|drawer-base|counter/;
const BED = /^bed-|bunk|cot|mattress|diwan/;
const SEAT = /sofa|loveseat|armchair|recliner|desk|dressing|study|dining-table|console|table/;
const TV = /tv|large-tv/;

interface Anchor {
  box: Box;
  id: string;
}

interface Ctx {
  room: Room;
  rc: Point;
  /** Blocked spans along each wall, in plan pixels along the wall. */
  doors: Record<Wall, Array<[number, number]>>;
  windows: Record<Wall, Array<[number, number]>>;
  external: Record<Wall, boolean>;
  hard: Box[];
  soft: Anchor[];
  placed: Array<{ kind: PointKind; box: Box; wall?: Wall }>;
}

const toLocal = (room: Room, rc: Point, p: Point) => rotatePoint(p, rc, -room.rotation);

function localBoxOf(room: Room, rc: Point, piece: { x: number; y: number; width: number; height: number; rotation: number }): Box {
  const c = { x: piece.x + piece.width / 2, y: piece.y + piece.height / 2 };
  const corners = [
    { x: piece.x, y: piece.y },
    { x: piece.x + piece.width, y: piece.y },
    { x: piece.x + piece.width, y: piece.y + piece.height },
    { x: piece.x, y: piece.y + piece.height },
  ].map((p) => toLocal(room, rc, rotatePoint(p, c, piece.rotation)));
  const xs = corners.map((p) => p.x);
  const ys = corners.map((p) => p.y);
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}

export function openingSpan(room: Room, rc: Point, o: Opening): { wall: Wall; span: [number, number] } | null {
  const c = { x: o.x + o.width / 2, y: o.y };
  const half = o.width / 2;
  const a = toLocal(room, rc, rotatePoint({ x: c.x - half, y: c.y }, c, o.rotation));
  const b = toLocal(room, rc, rotatePoint({ x: c.x + half, y: c.y }, c, o.rotation));
  const tol = ft(0.6);
  const { x, y, width: w, height: h } = room;
  const along = (lo: number, hi: number, v1: number, v2: number) => v1 >= lo - tol && v2 <= hi + tol && v2 >= lo - tol && v1 <= hi + tol;
  if (Math.abs(a.y - y) < tol && Math.abs(b.y - y) < tol && along(x, x + w, a.x, b.x)) return { wall: "top", span: [Math.min(a.x, b.x), Math.max(a.x, b.x)] };
  if (Math.abs(a.y - (y + h)) < tol && Math.abs(b.y - (y + h)) < tol && along(x, x + w, a.x, b.x)) return { wall: "bottom", span: [Math.min(a.x, b.x), Math.max(a.x, b.x)] };
  if (Math.abs(a.x - x) < tol && Math.abs(b.x - x) < tol && along(y, y + h, a.y, b.y)) return { wall: "left", span: [Math.min(a.y, b.y), Math.max(a.y, b.y)] };
  if (Math.abs(a.x - (x + w)) < tol && Math.abs(b.x - (x + w)) < tol && along(y, y + h, a.y, b.y)) return { wall: "right", span: [Math.min(a.y, b.y), Math.max(a.y, b.y)] };
  return null;
}

function buildCtx(floor: FloorPlan, room: Room, existing: FurniturePiece[]): Ctx {
  const rc = { x: room.x + room.width / 2, y: room.y + room.height / 2 };
  const doors: Ctx["doors"] = { top: [], right: [], bottom: [], left: [] };
  const windows: Ctx["windows"] = { top: [], right: [], bottom: [], left: [] };
  for (const o of floor.openings) {
    const s = openingSpan(room, rc, o);
    if (!s) continue;
    (o.type === "door" ? doors : windows)[s.wall].push(s.span);
  }
  const external = { top: true, right: true, bottom: true, left: true };
  for (const wall of WALLS) {
    const probes = [0.25, 0.5, 0.75].map((f) => {
      const p: Point =
        wall === "top" ? { x: room.x + room.width * f, y: room.y - ft(1) } : wall === "bottom" ? { x: room.x + room.width * f, y: room.y + room.height + ft(1) } : wall === "left" ? { x: room.x - ft(1), y: room.y + room.height * f } : { x: room.x + room.width + ft(1), y: room.y + room.height * f };
      return rotatePoint(p, rc, room.rotation);
    });
    const inside = probes.filter((p) => floor.rooms.some((r) => r.id !== room.id && pointInRoom(r, p))).length;
    external[wall] = inside < 2;
  }
  const roomBox: Box = { x: room.x, y: room.y, w: room.width, h: room.height };
  const hard: Box[] = [];
  const soft: Anchor[] = [];
  for (const piece of floor.furniture) {
    if (pointKindOf(piece.catalogId)) continue;
    const box = localBoxOf(room, rc, piece);
    if (!hits(box, roomBox)) continue;
    // Only count furniture whose centre is in this room, so a neighbour's wardrobe on the far side of a wall is ignored.
    const centre = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
    if (centre.x < room.x || centre.x > room.x + room.width || centre.y < room.y || centre.y > room.y + room.height) continue;
    if (HARD_BLOCK.test(piece.catalogId) && !COUNTER.test(piece.catalogId)) hard.push(box);
    soft.push({ box, id: piece.catalogId });
  }
  // Every nearby point counts, including a neighbour's across a shared wall.
  const near: Box = { x: room.x - ft(1), y: room.y - ft(1), w: room.width + ft(2), h: room.height + ft(2) };
  const placed = existing.map((p) => ({ kind: pointKindOf(p.catalogId) as PointKind, box: localBoxOf(room, rc, p) })).filter((p) => hits(p.box, near));
  return { room, rc, doors, windows, external, hard, soft, placed };
}

interface Cand {
  wall: Wall;
  /** Position along the wall, plan pixels. */
  t: number;
  /** Centre in room-local space. */
  centre: Point;
  box: Box;
}

function candidates(ctx: Ctx, kind: PointKind): Cand[] {
  const { room } = ctx;
  const def = POINT_BY_KIND.get(kind)!;
  const along = ft(def.widthFt);
  const depth = ft(def.heightFt);
  const d = WALL_HALF + 1 + depth / 2;
  const out: Cand[] = [];
  const corner = ft(0.9) + along / 2;
  for (const wall of WALLS) {
    const horizontal = wall === "top" || wall === "bottom";
    const start = horizontal ? room.x : room.y;
    const len = horizontal ? room.width : room.height;
    if (len < 2 * corner + 1) continue;
    for (let t = start + corner; t <= start + len - corner + 0.5; t += STEP) {
      const centre: Point =
        wall === "top" ? { x: t, y: room.y + d } : wall === "bottom" ? { x: t, y: room.y + room.height - d } : wall === "left" ? { x: room.x + d, y: t } : { x: room.x + room.width - d, y: t };
      const w = horizontal ? along : depth;
      const h = horizontal ? depth : along;
      out.push({ wall, t, centre, box: { x: centre.x - w / 2, y: centre.y - h / 2, w, h } });
    }
  }
  return out;
}

const spanGap = (t: number, half: number, [a, b]: [number, number]) => Math.max(0, Math.max(a - (t + half), t - half - b));

/**
 * Level 0 is the clean spot. Level 1 lets points sit closer together. Level 2 also allows a window span and a tighter door margin.
 * Tall furniture and door spans are never ignored: a gap in the report is better than a socket behind a wardrobe.
 */
function blockedBy(ctx: Ctx, c: Cand, kind: PointKind, level: number): boolean {
  const half = (c.wall === "top" || c.wall === "bottom" ? c.box.w : c.box.h) / 2;
  const doorMargin = level >= 2 ? ft(0.3) : ft(0.7);
  if (ctx.doors[c.wall].some((s) => spanGap(c.t, half, s) < doorMargin)) return true;
  if (level < 2 && kind !== "exhaust" && ctx.windows[c.wall].some((s) => spanGap(c.t, half, s) < ft(0.3))) return true;
  if (ctx.hard.some((b) => hits(c.box, b, 2))) return true;
  if (ctx.placed.some((p) => hits(c.box, p.box, level === 0 ? ft(0.3) : ft(0.1)))) return true;
  return false;
}

const nearest = (box: Box, targets: Box[]) => (targets.length ? Math.min(...targets.map((t) => gap(box, t))) : Infinity);

function score(ctx: Ctx, c: Cand, kind: PointKind): number {
  const { room } = ctx;
  const horizontal = c.wall === "top" || c.wall === "bottom";
  const start = horizontal ? room.x : room.y;
  const len = horizontal ? room.width : room.height;
  const mid = start + len / 2;
  const centred = -Math.abs(c.t - mid) / len; // gentle pull to the middle of a wall
  const anchor = (re: RegExp) => ctx.soft.filter((s) => re.test(s.id)).map((s) => s.box);
  const nearAnchor = (re: RegExp, reach: number, weight: number) => {
    const d = nearest(c.box, anchor(re));
    return d === Infinity ? 0 : Math.max(0, weight * (1 - d / reach));
  };
  const half = (horizontal ? c.box.w : c.box.h) / 2;
  const sockets = ctx.placed.filter((p) => p.kind === "socket-6a" || p.kind === "socket-16a").map((p) => p.box);
  const spread = Math.min(nearest(c.box, sockets), ft(12)) / ft(12);
  // Sockets already on this wall: spreading them round the room beats lining them up behind one sofa.
  const sameWall = ctx.placed.filter((p) => p.wall === c.wall && (p.kind === "socket-6a" || p.kind === "socket-16a")).length;
  const windowNear = ctx.windows[c.wall].some((s) => spanGap(c.t, half, s) < ft(8));
  const windowOn = ctx.windows[c.wall].some((s) => spanGap(c.t, half, s) <= 0);

  switch (kind) {
    case "switchboard": {
      const doors = ctx.doors[c.wall];
      const toDoor = doors.length ? Math.min(...doors.map((s) => spanGap(c.t, half, s))) : Infinity;
      const near = toDoor === Infinity ? 0 : 10 - Math.min(toDoor, ft(10)) / ft(1);
      const others = ctx.placed.filter((p) => p.kind === "switchboard");
      const crowd = others.some((p) => gap(c.box, p.box) < ft(3)) ? -4 : 0;
      // No door on any wall: fall back to a corner.
      return near + crowd + (Object.values(ctx.doors).every((l) => !l.length) ? -Math.abs(c.t - start) / ft(10) : 0);
    }
    case "ac":
      return (ctx.external[c.wall] ? 4 : 0) + (windowNear ? 3 : 0) + nearAnchor(/^bed-|bunk|sofa|diwan/, ft(6), 2) + centred;
    case "exhaust":
      return (windowOn ? 8 : windowNear ? 4 : 0) + (ctx.external[c.wall] ? 3 : 0) + centred;
    case "geyser":
      return nearAnchor(/shower|bathtub|tub/, ft(4), 5) + (ctx.external[c.wall] ? 1 : 0) + centred;
    case "tv":
      return nearAnchor(TV, ft(2), 12) + centred;
    case "data":
      return nearAnchor(TV, ft(3), 8) + centred;
    case "fridge":
      return nearAnchor(/refrigerator|fridge/, ft(2), 12) + centred;
    case "induction":
      return nearAnchor(/induction|range|hob|cooktop/, ft(2), 12) + nearAnchor(COUNTER, ft(2), 3) + centred;
    case "chimney":
      return nearAnchor(/induction|range|hob|cooktop/, ft(4), 8) + (ctx.external[c.wall] ? 2 : 0) + centred;
    case "washing":
      return nearAnchor(/washer|washing|dryer/, ft(2), 12) + centred;
    case "ev":
      return nearAnchor(/ev-charger|car|vehicle/, ft(4), 10) + (ctx.external[c.wall] ? 2 : 0) + centred;
    case "inverter":
      return nearAnchor(/inverter|battery/, ft(2), 12) + centred;
    case "socket-6a":
      return spread * 3 - sameWall * 1.5 + nearAnchor(BED, ft(2), 5) + nearAnchor(SEAT, ft(2), 0.5) + centred * 0.5;
    case "socket-16a":
      return spread * 3 - sameWall * 1.5 + nearAnchor(COUNTER, ft(0.5), 4) + nearAnchor(/refrigerator|washer|dryer/, ft(3), 2) + centred * 0.5;
    case "cctv":
    case "bell": {
      const doors = ctx.doors[c.wall];
      const toDoor = doors.length ? Math.min(...doors.map((s) => spanGap(c.t, half, s))) : Infinity;
      const near = toDoor === Infinity ? 0 : 8 - Math.min(toDoor, ft(8)) / ft(1);
      const sb = ctx.placed.filter((p) => p.kind === "switchboard").map((p) => p.box);
      return near + (ctx.external[c.wall] ? 3 : 0) + (nearest(c.box, sb) < ft(1.5) ? -3 : 0);
    }
    default:
      return spread * 2 + centred;
  }
}

function placeWallPoint(ctx: Ctx, kind: PointKind): { cand: Cand; wall: Wall } | null {
  const all = candidates(ctx, kind);
  for (let level = 0; level <= 2; level++) {
    let best: Cand | null = null;
    let bestScore = -Infinity;
    for (const c of all) {
      if (blockedBy(ctx, c, kind, level)) continue;
      const s = score(ctx, c, kind);
      if (s > bestScore) {
        bestScore = s;
        best = c;
      }
    }
    if (best) return { cand: best, wall: best.wall };
  }
  return null;
}

const CEILING: PointKind[] = ["light", "fan"];

/** Centres of an even grid over the room, nearest-to-middle first. */
function ceilingCells(room: Room, n: number): Point[] {
  const cols = Math.max(1, Math.round(Math.sqrt((n * room.width) / room.height)));
  const rows = Math.max(1, Math.ceil(n / cols));
  const cells: Point[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push({ x: room.x + (room.width * (c + 1)) / (cols + 1), y: room.y + (room.height * (r + 1)) / (rows + 1) });
  const mid = { x: room.x + room.width / 2, y: room.y + room.height / 2 };
  return cells.sort((a, b) => Math.hypot(a.x - mid.x, a.y - mid.y) - Math.hypot(b.x - mid.x, b.y - mid.y));
}

/** Order matters: anchored and dedicated points claim their spots before generic sockets spread around them. */
const WALL_ORDER: PointKind[] = ["db", "inverter", "ac", "exhaust", "geyser", "tv", "data", "fridge", "induction", "chimney", "washing", "ev", "pump", "switchboard", "socket-16a", "socket-6a", "wall-light", "cctv", "bell"];

export interface Suggestion {
  pieces: FurniturePiece[];
  /** Rooms too small for wall points, by id. They still get a light. */
  tooSmall: string[];
}

/**
 * Points to add so every room reaches its recipe, placed with the plan in mind: clear of door swings and windows,
 * not behind tall furniture, beside doors for switch boards, near beds for 6 A sockets, at counters for kitchen sockets,
 * on outside walls for AC and exhaust fans. Existing points count and are respected, so a second run adds nothing.
 */
export type Need = Partial<Record<PointKind, number>>;

export function planPoints(floor: FloorPlan, need: (room: Room, have: Need) => Need, homeLevel: PointKind[], homeHas: ReadonlySet<PointKind>): Suggestion {
  const existing = floorPoints(floor);
  const added: FurniturePiece[] = [];
  const tooSmall: string[] = [];

  const make = (kind: PointKind, local: Point, room: Room, rot: number, rc: Point): FurniturePiece => {
    const def = POINT_BY_KIND.get(kind)!;
    const w = ft(def.widthFt);
    const h = ft(def.heightFt);
    const p = rotatePoint(local, rc, room.rotation);
    return { id: newId(), catalogId: def.catalogId, name: def.name, x: p.x - w / 2, y: p.y - h / 2, width: w, height: h, rotation: (room.rotation + rot) % 360, fill: "#ffffff" };
  };

  const placeInRoom = (room: Room, wanted: Partial<Record<PointKind, number>>) => {
    const rc = { x: room.x + room.width / 2, y: room.y + room.height / 2 };
    const inRoom = existing.filter((p) => p.roomId === room.id).map((p) => p.piece);
    const ctx = buildCtx(floor, room, [...existing.map((p) => p.piece), ...added]);
    const small = Math.min(room.width, room.height) < ft(3);
    if (small) tooSmall.push(room.id);

    const ceiling: PointKind[] = [];
    for (const kind of CEILING) for (let i = 0; i < (wanted[kind] ?? 0); i++) ceiling.push(kind);
    const nCeil = ceiling.length + inRoom.filter((p) => CEILING.includes(pointKindOf(p.catalogId) as PointKind)).length;
    if (ceiling.length) {
      const clear = (piece: FurniturePiece) => !ctx.placed.some((p) => hits(localBoxOf(room, rc, piece), p.box, ft(0.3)));
      const put = (kind: PointKind, piece: FurniturePiece) => {
        added.push(piece);
        ctx.placed.push({ kind, box: localBoxOf(room, rc, piece) });
      };
      if (small) {
        if (wanted.light) {
          const piece = make("light", { x: rc.x, y: rc.y }, room, 0, rc);
          if (clear(piece)) put("light", piece);
        }
      } else {
        // Fans take the cells nearest the middle, lights the rest, so the two never share a spot. A cell that a wall point
        // already occupies is skipped; if the room has no clear cell left the point stays unplaced and the report flags it.
        const cells = ceilingCells(room, nCeil);
        const takenByExisting = inRoom.filter((p) => CEILING.includes(pointKindOf(p.catalogId) as PointKind)).map((p) => toLocal(room, rc, { x: p.x + p.width / 2, y: p.y + p.height / 2 }));
        const free = cells.filter((cell) => !takenByExisting.some((e) => Math.hypot(e.x - cell.x, e.y - cell.y) < ft(2.5)));
        const order = [...ceiling.filter((k) => k === "fan"), ...ceiling.filter((k) => k === "light")];
        let next = 0;
        for (const kind of order) {
          while (next < free.length) {
            const piece = make(kind, free[next++], room, 0, rc);
            if (clear(piece)) {
              put(kind, piece);
              break;
            }
          }
        }
      }
    }
    if (small) return;

    for (const kind of WALL_ORDER) {
      const n = wanted[kind] ?? 0;
      for (let i = 0; i < n; i++) {
        const spot = placeWallPoint(ctx, kind);
        if (!spot) break;
        added.push(make(kind, spot.cand.centre, room, ROT[spot.wall], rc));
        ctx.placed.push({ kind, box: spot.cand.box, wall: spot.wall });
      }
    }
  };

  // Home-level items (one DB, one inverter): beside the entrance, or in the best-suited room.
  for (const kind of homeLevel) {
    if (homeHas.has(kind) || existing.some((p) => p.kind === kind) || added.some((p) => p.catalogId === POINT_BY_KIND.get(kind)!.catalogId)) continue;
    const host = hostFor(kind, floor.rooms);
    if (host) placeInRoom(host, { [kind]: 1 });
  }


  for (const room of floor.rooms) {
    const have: Partial<Record<PointKind, number>> = {};
    for (const p of existing) if (p.roomId === room.id) have[p.kind] = (have[p.kind] ?? 0) + 1;
    const wanted = need(room, have);
    if (Object.keys(wanted).length) placeInRoom(room, wanted);
  }

  return { pieces: added, tooSmall };
}

function hostFor(kind: PointKind, rooms: Room[]): Room | undefined {
  const pick = (...types: Room["type"][]) => types.map((t) => rooms.find((r) => r.type === t)).find(Boolean);
  if (kind === "db") return pick("foyer", "living") ?? rooms[0];
  if (kind === "inverter") return pick("utility", "store");
  return rooms[0];
}
