import { PX_PER_FT } from "@/lib/constants";
import { getCatalogItem } from "@/lib/catalog/objectCatalog";
import { newId } from "@/lib/id";
import type { FurniturePiece, Opening, Room } from "@/lib/types";

/**
 * Turns a bare set of rooms into a lived-in starter plan: doors on the walls rooms share, windows on exterior walls,
 * and furniture placed against walls clear of door swings. Everything here works in feet; callers convert to pixels.
 */

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface FtRoom extends Box {
  id: string;
  type: Room["type"];
  name: string;
}

export interface FtDoor {
  /** The room the door belongs to (it swings into this room). */
  room: string;
  /** The room on the other side, or null for an exterior door. */
  other: string | null;
  cx: number;
  cy: number;
  width: number;
  orient: "h" | "v";
  kind: "door" | "doorway" | "toilet" | "main" | "sliding";
  rotation: number;
  flipY: boolean;
  /** Box inside `room` that must stay clear for the swing. */
  clear: Box;
}

const EPS = 0.05;
const MIN_SHARED = 2.5;

const inside = (a: Box, b: Box, m = 0) => a.x >= b.x + m - EPS && a.y >= b.y + m - EPS && a.x + a.w <= b.x + b.w - m + EPS && a.y + a.h <= b.y + b.h - m + EPS;
const hit = (a: Box, b: Box, pad = 0) => a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;

interface Shared {
  orient: "h" | "v";
  pos: number;
  lo: number;
  hi: number;
  /** Which side of `a` the shared edge is on. */
  side: "top" | "bottom" | "left" | "right";
}

export function sharedEdge(a: Box, b: Box): Shared | null {
  const overlap = (a1: number, a2: number, b1: number, b2: number) => [Math.max(a1, b1), Math.min(a2, b2)] as const;
  if (Math.abs(a.x + a.w - b.x) < EPS) {
    const [lo, hi] = overlap(a.y, a.y + a.h, b.y, b.y + b.h);
    if (hi - lo >= MIN_SHARED) return { orient: "v", pos: b.x, lo, hi, side: "right" };
  }
  if (Math.abs(b.x + b.w - a.x) < EPS) {
    const [lo, hi] = overlap(a.y, a.y + a.h, b.y, b.y + b.h);
    if (hi - lo >= MIN_SHARED) return { orient: "v", pos: a.x, lo, hi, side: "left" };
  }
  if (Math.abs(a.y + a.h - b.y) < EPS) {
    const [lo, hi] = overlap(a.x, a.x + a.w, b.x, b.x + b.w);
    if (hi - lo >= MIN_SHARED) return { orient: "h", pos: b.y, lo, hi, side: "bottom" };
  }
  if (Math.abs(b.y + b.h - a.y) < EPS) {
    const [lo, hi] = overlap(a.x, a.x + a.w, b.x, b.x + b.w);
    if (hi - lo >= MIN_SHARED) return { orient: "h", pos: a.y, lo, hi, side: "top" };
  }
  return null;
}

// ---------------------------------------------------------------- doors

type Role =
  | "circ" | "living" | "foyer" | "dining" | "kitchen" | "bed" | "bath" | "dress" | "study" | "balcony"
  | "terrace" | "stair" | "parking" | "utility" | "store" | "pooja" | "other";

export function roleOf(r: Pick<FtRoom, "type" | "name">): Role {
  if (/passage|landing|lobby|corridor/i.test(r.name)) return "circ";
  switch (r.type) {
    case "living": return "living";
    case "foyer": return "foyer";
    case "dining": return "dining";
    case "kitchen": return "kitchen";
    case "bedroom": case "master-bedroom": return "bed";
    case "bathroom": case "toilet": return "bath";
    case "dress": return "dress";
    case "study": return "study";
    case "balcony": return "balcony";
    case "terrace": return "terrace";
    case "staircase": return "stair";
    case "parking": return "parking";
    case "utility": return "utility";
    case "store": return "store";
    case "pooja": return "pooja";
    default: return "other";
  }
}

const isAttachedBath = (r: FtRoom) => /attached|master bath|ensuite|^bath \d/i.test(r.name);

/** Lower is better; a missing role means "never connect these two". */
function preference(room: FtRoom): Partial<Record<Role, number>> {
  switch (roleOf(room)) {
    case "foyer": return { living: 0, circ: 1, other: 2 };
    case "living": return { foyer: 0, circ: 1, dining: 2, parking: 8 };
    case "dining": return { living: 0, circ: 1, foyer: 3 };
    case "kitchen": return { dining: 0, living: 1, circ: 2 };
    case "utility": return { kitchen: 0, dining: 1, circ: 2, store: 3 };
    case "pooja": return { living: 0, dining: 1, foyer: 2, circ: 3 };
    case "store": return { kitchen: 1, dining: 0, circ: 1, utility: 2, living: 3 };
    case "bed": return { circ: 0, living: 1, dining: 2, foyer: 3, stair: 4 };
    case "bath":
      return isAttachedBath(room)
        ? { bed: 0, dress: 1, circ: 2, living: 3, other: 4, study: 5 }
        : { circ: 0, living: 1, dining: 2, foyer: 3, stair: 4, bed: 6, other: 5, study: 5 };
    case "dress": return { bed: 0, bath: 1 };
    case "study": return { circ: 0, living: 1, dining: 2, foyer: 3, bed: 5, stair: 6 };
    case "balcony": return { living: 0, bed: 1, dining: 2, study: 3, circ: 4, other: 5 };
    case "terrace": return { stair: 0, circ: 1, living: 2, bed: 3, other: 4 };
    case "stair": return { circ: 0, living: 1, foyer: 2, dining: 3 };
    case "parking": return { foyer: 0, living: 1 };
    case "circ": return { dining: 0, living: 1, stair: 2, foyer: 3 };
    default: return { circ: 0, living: 1, stair: 2, foyer: 3, dining: 4 };
  }
}

function doorKind(room: FtRoom, other: FtRoom): FtDoor["kind"] {
  const a = roleOf(room);
  const b = roleOf(other);
  if (a === "balcony" || a === "terrace") return "sliding";
  if (a === "bath") return "toilet";
  if (a === "parking" || a === "stair") return "doorway";
  if ((a === "dining" && b === "living") || (a === "living" && b === "dining") || a === "pooja") return "doorway";
  if (a === "kitchen" && (b === "dining" || b === "living")) return "doorway";
  if (a === "circ") return "doorway";
  return "door";
}

const WIDTH: Record<FtDoor["kind"], number> = { door: 3, doorway: 4, toilet: 2.5, main: 4, sliding: 5 };

/** Where a door of `width` goes on a shared edge: centred, nudged clear of doors already there. */
function slot(shared: Shared, width: number, taken: Array<{ orient: string; pos: number; c: number; w: number }>): number {
  const w = Math.min(width, shared.hi - shared.lo - 1);
  let c = (shared.lo + shared.hi) / 2;
  for (const t of taken) {
    if (t.orient !== shared.orient || Math.abs(t.pos - shared.pos) > EPS) continue;
    if (Math.abs(t.c - c) < (t.w + w) / 2 + 0.3) c = t.c + (t.w + w) / 2 + 0.3 <= shared.hi - w / 2 ? t.c + (t.w + w) / 2 + 0.3 : t.c - (t.w + w) / 2 - 0.3;
  }
  return Math.max(shared.lo + w / 2, Math.min(shared.hi - w / 2, c));
}

function makeDoor(room: FtRoom, other: FtRoom | null, shared: Shared, kind: FtDoor["kind"], c: number, width: number): FtDoor {
  const h = shared.orient === "h";
  const cx = h ? c : shared.pos;
  const cy = h ? shared.pos : c;
  // the swing arc points one way in local space; pick the rotation/flip that puts it inside `room`
  const rotation = h ? 0 : 90;
  const flipY = shared.side === "top" || shared.side === "left" ? (h ? true : false) : h ? false : true;
  const depth = { door: 3, toilet: 2.2, sliding: 1.5, doorway: 0.6, main: 3.5 }[kind];
  const clear: Box = h
    ? { x: c - width / 2, y: shared.side === "bottom" ? shared.pos - depth : shared.pos, w: width, h: depth }
    : { x: shared.side === "right" ? shared.pos - depth : shared.pos, y: c - width / 2, w: depth, h: width };
  return { room: room.id, other: other?.id ?? null, cx, cy, width, orient: shared.orient, kind, rotation, flipY, clear };
}

export function planDoors(rooms: FtRoom[]): FtDoor[] {
  const doors: FtDoor[] = [];
  const taken: Array<{ orient: string; pos: number; c: number; w: number }> = [];
  const paired = new Set<string>();
  const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

  for (const room of rooms) {
    const prefs = preference(room);
    let best: { other: FtRoom; shared: Shared; rank: number } | null = null;
    for (const other of rooms) {
      if (other.id === room.id) continue;
      const rank = prefs[roleOf(other)];
      const shared = sharedEdge(room, other);
      if (rank === undefined || !shared) continue;
      if (!best || rank < best.rank || (rank === best.rank && shared.hi - shared.lo > best.shared.hi - best.shared.lo)) best = { other, shared, rank };
    }
    if (!best || paired.has(pairKey(room.id, best.other.id))) continue;
    paired.add(pairKey(room.id, best.other.id));
    const kind = doorKind(room, best.other);
    const width = Math.min(WIDTH[kind], best.shared.hi - best.shared.lo - 1);
    const c = slot(best.shared, width, taken);
    taken.push({ orient: best.shared.orient, pos: best.shared.pos, c, w: width });
    doors.push(makeDoor(room, best.other, best.shared, kind, c, width));
  }

  // main entrance: on an outside wall of the foyer, else of the living room
  const entrance = rooms.find((r) => r.type === "foyer") ?? rooms.find((r) => r.type === "living") ?? rooms[0];
  if (entrance) {
    const minY = Math.min(...rooms.map((r) => r.y));
    const minX = Math.min(...rooms.map((r) => r.x));
    const onTop = Math.abs(entrance.y - minY) < EPS;
    const onLeft = Math.abs(entrance.x - minX) < EPS;
    const porchDoor = doors.find((d) => (d.room === entrance.id || d.other === entrance.id) && [d.room, d.other].some((id) => rooms.find((r) => r.id === id)?.type === "parking"));
    // with no foyer and a porch in front, the porch opening is the front door (side walls may be shared with neighbours)
    if (porchDoor && (entrance.type !== "foyer" || (!onTop && !onLeft))) {
      porchDoor.kind = "main";
    } else if (onTop || onLeft) {
      const h = onTop;
      const pos = h ? entrance.y : entrance.x;
      const lo = h ? entrance.x : entrance.y;
      const hi = h ? entrance.x + entrance.w : entrance.y + entrance.h;
      const shared: Shared = { orient: h ? "h" : "v", pos, lo, hi, side: h ? "top" : "left" };
      const width = Math.min(WIDTH.main, hi - lo - 1);
      const c = slot(shared, width, taken);
      taken.push({ orient: shared.orient, pos, c, w: width });
      doors.push(makeDoor(entrance, null, shared, "main", c, width));
    }
  }
  return doors;
}

/** Rooms reachable from the entrance by walking through doors. Used to prove a plan has no sealed-off room. */
export function reachableRooms(rooms: FtRoom[], doors: FtDoor[], startIds?: string[]): Set<string> {
  const start = startIds ?? [...doors.filter((d) => d.other === null).map((d) => d.room), ...rooms.filter((r) => r.type === "parking").map((r) => r.id)];
  const seen = new Set<string>(start);
  const queue = [...start];
  while (queue.length) {
    const id = queue.pop()!;
    for (const d of doors) {
      const next = d.room === id ? d.other : d.other === id ? d.room : null;
      if (next && !seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}

// ---------------------------------------------------------------- windows

export interface FtWindow {
  room: string;
  cx: number;
  cy: number;
  width: number;
  rotation: number;
  catalogId: string;
}

function windowsFor(room: FtRoom, rooms: FtRoom[], doors: FtDoor[]): FtWindow[] {
  const role = roleOf(room);
  const small = role === "bath" || role === "utility";
  if (!["living", "bed", "kitchen", "dining", "study", "bath", "utility"].includes(role)) return [];
  const probe = (x: number, y: number) => !rooms.some((r) => r.id !== room.id && x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h);
  const sides = [
    { len: room.w, cx: room.x + room.w / 2, cy: room.y, test: [room.x + room.w / 2, room.y - 1.2], rot: 0 },
    { len: room.w, cx: room.x + room.w / 2, cy: room.y + room.h, test: [room.x + room.w / 2, room.y + room.h + 1.2], rot: 0 },
    { len: room.h, cx: room.x, cy: room.y + room.h / 2, test: [room.x - 1.2, room.y + room.h / 2], rot: 90 },
    { len: room.h, cx: room.x + room.w, cy: room.y + room.h / 2, test: [room.x + room.w + 1.2, room.y + room.h / 2], rot: 90 },
  ]
    .filter((s) => probe(s.test[0], s.test[1]) && s.len >= (small ? 3 : 5))
    // keep clear of the main door
    .filter((s) => !doors.some((d) => d.other === null && d.room === room.id && Math.hypot(d.cx - s.cx, d.cy - s.cy) < 1))
    .sort((a, b) => b.len - a.len);
  const count = role === "living" || role === "bed" ? (room.w * room.h >= 150 && sides.length > 1 ? 2 : 1) : 1;
  return sides.slice(0, count).map((s) => ({
    room: room.id,
    cx: s.cx,
    cy: s.cy,
    rotation: s.rot,
    width: small ? 2 : role === "living" ? Math.min(5, s.len - 2) : Math.min(4, s.len - 2),
    catalogId: small ? "win-bath" : role === "living" ? "win-french" : "win-standard",
  }));
}

// ---------------------------------------------------------------- furniture

type Wall = "top" | "right" | "bottom" | "left";
type Align = "start" | "center" | "end";
const ROT: Record<Wall, number> = { top: 0, right: 90, bottom: 180, left: 270 };
const OPPOSITE: Record<Wall, Wall> = { top: "bottom", bottom: "top", left: "right", right: "left" };

interface Spec {
  id: string;
  name?: string;
  w?: number;
  h?: number;
  walls?: Wall[];
  aligns?: Align[];
  /** Stretch the long side to fit the wall, up to this length. */
  stretch?: number;
  /** Free space needed on every side (islands). */
  clear?: number;
  free?: boolean;
  fill?: string;
}

interface Placed {
  piece: FurniturePiece;
  rect: Box;
  wall?: Wall;
}

function size(spec: Spec): { w: number; h: number } {
  const item = getCatalogItem(spec.id);
  return { w: spec.w ?? item?.widthFt ?? 2, h: spec.h ?? item?.heightFt ?? 2 };
}

const WALL_GAP = 0.1;

function place(room: FtRoom, spec: Spec, placed: Placed[], clearZones: Box[]): Placed | null {
  const item = getCatalogItem(spec.id);
  const { w, h } = size(spec);
  const walls = spec.walls ?? ["top", "bottom", "left", "right"];
  const aligns = spec.aligns ?? ["center", "start", "end"];
  const pad = spec.clear ?? 0.15;
  const candidates: Array<{ rect: Box; rot: number; wall?: Wall; w: number; h: number }> = [];

  if (spec.free) {
    candidates.push({ rect: { x: room.x + (room.w - w) / 2, y: room.y + (room.h - h) / 2, w, h }, rot: 0, w, h });
    // lengthwise the other way, for narrow rooms
    candidates.push({ rect: { x: room.x + (room.w - h) / 2, y: room.y + (room.h - w) / 2, w: h, h: w }, rot: 90, w, h });
  }
  for (const wall of walls) {
    const alongLen = wall === "top" || wall === "bottom" ? room.w : room.h;
    let pw = w;
    if (spec.stretch) pw = Math.max(w, Math.min(spec.stretch, alongLen - 0.6));
    if (spec.stretch && pw > alongLen - 0.2) pw = alongLen - 0.6;
    const horizontal = wall === "top" || wall === "bottom";
    const rw = horizontal ? pw : h;
    const rh = horizontal ? h : pw;
    for (const align of aligns) {
      let x: number;
      let y: number;
      if (horizontal) {
        x = align === "start" ? room.x + WALL_GAP : align === "end" ? room.x + room.w - rw - WALL_GAP : room.x + (room.w - rw) / 2;
        y = wall === "top" ? room.y + WALL_GAP : room.y + room.h - rh - WALL_GAP;
      } else {
        y = align === "start" ? room.y + WALL_GAP : align === "end" ? room.y + room.h - rh - WALL_GAP : room.y + (room.h - rh) / 2;
        x = wall === "left" ? room.x + WALL_GAP : room.x + room.w - rw - WALL_GAP;
      }
      candidates.push({ rect: { x, y, w: rw, h: rh }, rot: ROT[wall], wall, w: pw, h });
    }
  }
  for (const c of candidates) {
    const grown = { x: c.rect.x - pad, y: c.rect.y - pad, w: c.rect.w + pad * 2, h: c.rect.h + pad * 2 };
    const ok =
      inside(spec.clear ? grown : c.rect, room, spec.clear ? 0 : 0) &&
      !placed.some((p) => hit(c.rect, p.rect, pad)) &&
      !clearZones.some((z) => hit(c.rect, z, -0.15));
    if (!ok) continue;
    const piece: FurniturePiece = {
      id: newId(),
      catalogId: spec.id,
      name: spec.name ?? item?.name ?? spec.id,
      x: (c.rect.x + c.rect.w / 2 - c.w / 2) * PX_PER_FT,
      y: (c.rect.y + c.rect.h / 2 - c.h / 2) * PX_PER_FT,
      width: c.w * PX_PER_FT,
      height: c.h * PX_PER_FT,
      rotation: c.rot,
      fill: spec.fill ?? item?.fill,
    };
    return { piece, rect: c.rect, wall: c.wall };
  }
  return null;
}

/** Furniture list for a room, in priority order, as functions so later items can react to earlier ones. */
function furnish(room: FtRoom, ctx: { top: boolean; clearZones: Box[] }): FurniturePiece[] {
  const placed: Placed[] = [];
  const area = room.w * room.h;
  const add = (spec: Spec) => {
    const p = place(room, spec, placed, ctx.clearZones);
    if (p) placed.push(p);
    return p;
  };
  const role = roleOf(room);
  const name = room.name;

  switch (role) {
    case "bed": {
      const master = room.type === "master-bedroom";
      const big = master && room.w >= 13 && room.h >= 12;
      const bed = add({ id: big ? "bed-king-bench" : master ? "bed-king" : "bed-queen", walls: ["top", "left", "right", "bottom"], aligns: ["center", "start", "end"] });
      if (bed?.wall) {
        // bedside tables flank the headboard
        const r = bed.rect;
        const t = 1.5;
        const spots: Box[] =
          bed.wall === "top" ? [{ x: r.x - t - 0.1, y: r.y, w: t, h: t }, { x: r.x + r.w + 0.1, y: r.y, w: t, h: t }]
          : bed.wall === "bottom" ? [{ x: r.x - t - 0.1, y: r.y + r.h - t, w: t, h: t }, { x: r.x + r.w + 0.1, y: r.y + r.h - t, w: t, h: t }]
          : bed.wall === "left" ? [{ x: r.x, y: r.y - t - 0.1, w: t, h: t }, { x: r.x, y: r.y + r.h + 0.1, w: t, h: t }]
          : [{ x: r.x + r.w - t, y: r.y - t - 0.1, w: t, h: t }, { x: r.x + r.w - t, y: r.y + r.h + 0.1, w: t, h: t }];
        const item = getCatalogItem("nightstand");
        for (const s of spots) {
          if (!inside(s, room, 0.05) || ctx.clearZones.some((z) => hit(s, z)) || placed.some((p) => hit(s, p.rect))) continue;
          const piece: FurniturePiece = { id: newId(), catalogId: "nightstand", name: "Bedside Table", x: s.x * PX_PER_FT, y: s.y * PX_PER_FT, width: t * PX_PER_FT, height: t * PX_PER_FT, rotation: 0, fill: item?.fill };
          placed.push({ piece, rect: s });
        }
      }
      if (area >= 110) add({ id: master ? "wardrobe-7" : "wardrobe-6", walls: ["bottom", "left", "right", "top"], aligns: ["start", "end", "center"], stretch: master ? 8 : 6 });
      break;
    }
    case "living": {
      const lounge = /lounge/i.test(name);
      const sofa = add({ id: "sofa-3", walls: ["bottom", "top", "left", "right"], aligns: ["center", "start", "end"] });
      const tvWall = sofa?.wall ? OPPOSITE[sofa.wall] : "top";
      add({ id: area >= 180 && !lounge ? "tv-wall-unit" : "tv-unit", walls: [tvWall, "top", "left", "right"], aligns: ["center", "start", "end"] });
      add({ id: "coffee-table", free: true, walls: [], clear: 1 });
      if (area >= 160) add({ id: "armchair", walls: ["left", "right", "top"], aligns: ["start", "end", "center"] });
      if (area >= 200) add({ id: "large-planter", walls: ["top", "bottom"], aligns: ["start", "end"] });
      break;
    }
    case "dining": {
      const table =
        (area >= 90 && add({ id: "dining-6", free: true, walls: [], clear: 1.8 })) ||
        (area >= 90 && add({ id: "dining-6", free: true, walls: [], clear: 1.1 })) ||
        add({ id: "dining-4", free: true, walls: [], clear: 1.2 }) ||
        add({ id: "dining-4", free: true, walls: [], clear: 0.5 });
      void table;
      if (area >= 90) add({ id: "bar-unit", walls: ["top", "left", "right", "bottom"], aligns: ["center", "start", "end"] });
      break;
    }
    case "kitchen": {
      add({ id: "kitchen-counter", walls: ["top", "left", "bottom"], aligns: ["start", "end", "center"], stretch: 9 });
      add({ id: "fridge", walls: ["top", "right", "left"], aligns: ["end", "start"] });
      if (area >= 100 && /open/i.test(name)) add({ id: "kitchen-island-modern", free: true, walls: [], clear: 2.4 });
      if (area >= 80) add({ id: "kitchen-counter", name: "Kitchen Counter", walls: ["left", "right"], aligns: ["end", "start"], stretch: 7 });
      break;
    }
    case "utility": {
      add({ id: "washing", walls: ["top", "left", "right", "bottom"], aligns: ["start", "end"] });
      add({ id: "utility-sink", walls: ["top", "left", "right", "bottom"], aligns: ["end", "start"] });
      break;
    }
    case "bath": {
      const toilet = room.type === "toilet" || area < 28;
      add({ id: "wc", walls: ["top", "left", "right", "bottom"], aligns: ["start", "end", "center"] });
      add({ id: "basin", walls: ["top", "left", "right", "bottom"], aligns: ["end", "start", "center"] });
      if (!toilet && area >= 30) add({ id: "shower", walls: ["bottom", "left", "right", "top"], aligns: ["end", "start"] });
      break;
    }
    case "study": {
      const desk = add({ id: "wfh-desk", walls: ["top", "left", "right", "bottom"], aligns: ["center", "start", "end"] });
      if (desk) {
        const r = desk.rect;
        const spot: Box = desk.wall === "top" ? { x: r.x + r.w / 2 - 1, y: r.y + r.h, w: 2, h: 2 } : desk.wall === "bottom" ? { x: r.x + r.w / 2 - 1, y: r.y - 2, w: 2, h: 2 } : desk.wall === "left" ? { x: r.x + r.w, y: r.y + r.h / 2 - 1, w: 2, h: 2 } : { x: r.x - 2, y: r.y + r.h / 2 - 1, w: 2, h: 2 };
        if (inside(spot, room, 0.05) && !ctx.clearZones.some((z) => hit(spot, z))) {
          const item = getCatalogItem("office-chair");
          placed.push({ piece: { id: newId(), catalogId: "office-chair", name: "Chair", x: spot.x * PX_PER_FT, y: spot.y * PX_PER_FT, width: 2 * PX_PER_FT, height: 2 * PX_PER_FT, rotation: 0, fill: item?.fill }, rect: spot });
        }
      }
      add({ id: "bookshelf-wall", walls: ["left", "right", "bottom", "top"], aligns: ["center", "start", "end"], stretch: 7 });
      break;
    }
    case "dress": {
      add({ id: "wardrobe-7", walls: ["top", "left", "right", "bottom"], aligns: ["start", "end", "center"], stretch: 8 });
      add({ id: "wardrobe-7", name: "Wardrobe", walls: ["left", "right", "bottom"], aligns: ["start", "end", "center"], stretch: 8 });
      break;
    }
    case "foyer": {
      add({ id: "shoe-bench", walls: ["left", "right", "bottom", "top"], aligns: ["start", "end", "center"] });
      add({ id: "foyer-console", walls: ["bottom", "right", "left", "top"], aligns: ["center", "end", "start"] });
      break;
    }
    case "pooja": {
      add({ id: "pooja-wall-unit", walls: ["top", "right", "left", "bottom"], aligns: ["center", "start", "end"], stretch: 4 });
      break;
    }
    case "parking": {
      if (room.h < 14) {
        // a shallow porch is for two-wheelers: scooters standing end-on
        const item = getCatalogItem("scooter");
        const n = Math.max(1, Math.min(3, Math.floor((room.w - 1) / 3.5)));
        for (let i = 0; i < n; i++) {
          const rect: Box = { x: room.x + (room.w / n) * i + (room.w / n - 2) / 2, y: room.y + (room.h - 5.5) / 2, w: 2, h: 5.5 };
          placed.push({
            piece: { id: newId(), catalogId: "scooter", name: "Scooter", x: (rect.x + 1 - 2.75) * PX_PER_FT, y: (rect.y + 2.75 - 1) * PX_PER_FT, width: 5.5 * PX_PER_FT, height: 2 * PX_PER_FT, rotation: 90, fill: item?.fill },
            rect,
          });
        }
        break;
      }
      const bays = room.w >= 16 ? 2 : 1;
      const bw = room.w / bays;
      for (let i = 0; i < bays; i++) {
        const item = getCatalogItem("car");
        const w = 5.5;
        const h = 11.5;
        const rect: Box = { x: room.x + bw * i + (bw - w) / 2, y: room.y + Math.min(2, Math.max(0.5, room.h - h - 0.5)), w, h };
        if (!inside(rect, room)) continue;
        placed.push({ piece: { id: newId(), catalogId: "car", name: bays === 2 ? `Car ${i + 1}` : "Car", x: rect.x * PX_PER_FT, y: rect.y * PX_PER_FT, width: w * PX_PER_FT, height: h * PX_PER_FT, rotation: 0, fill: item?.fill }, rect });
      }
      add({ id: "ev-charger", walls: ["left", "right", "bottom"], aligns: ["center"], clear: 0 });
      break;
    }
    case "stair": {
      const id = room.w < 5.5 ? "stair-straight" : "stair-dogleg";
      placed.push({
        piece: { id: newId(), catalogId: id, name: "Staircase", x: room.x * PX_PER_FT, y: room.y * PX_PER_FT, width: room.w * PX_PER_FT, height: room.h * PX_PER_FT, rotation: 0, fill: "#f5f5f4" },
        rect: room,
      });
      break;
    }
    case "balcony": {
      if (Math.min(room.w, room.h) >= 4.5 && area >= 40) add({ id: "balcony-bistro", walls: ["top", "bottom", "left", "right"], aligns: ["end", "start", "center"] });
      else add({ id: "balcony-planters", walls: ["bottom", "top"], aligns: ["center", "start"], stretch: 6 });
      break;
    }
    case "terrace": {
      if (/garden/i.test(name)) {
        add({ id: "large-planter", walls: ["top", "left"], aligns: ["start"] });
        add({ id: "large-planter", walls: ["bottom", "right"], aligns: ["end"] });
        if (area >= 150) add({ id: "outdoor-sofa", walls: ["bottom", "top"], aligns: ["center"] });
      } else if (ctx.top) {
        add({ id: "water-tank", walls: ["top", "left", "right", "bottom"], aligns: ["end", "start"] });
        add({ id: "solar-water-heater", walls: ["top", "right", "left", "bottom"], aligns: ["start", "end"] });
        if (area >= 160) add({ id: "solar-panel-array", walls: ["bottom", "right", "left"], aligns: ["start", "end"] });
        add({ id: "balcony-planters", walls: ["bottom", "left"], aligns: ["center"], stretch: 6 });
      } else {
        add({ id: "outdoor-sofa", walls: ["bottom", "top"], aligns: ["center", "start"] });
        add({ id: "balcony-planters", walls: ["top", "bottom"], aligns: ["start", "end"], stretch: 6 });
      }
      break;
    }
    case "store": {
      add({ id: "storage-shelves", walls: ["top", "left", "right", "bottom"], aligns: ["start", "center", "end"], stretch: 7 });
      if (area >= 90) add({ id: "storage-shelves", walls: ["left", "right", "bottom"], aligns: ["start", "end"], stretch: 7 });
      break;
    }
    case "other": {
      if (/theatre|theater/i.test(name)) {
        const seats = add({ id: "recliner-set", walls: ["bottom", "top"], aligns: ["center"] });
        add({ id: "tv-wall-unit", walls: [seats?.wall ? OPPOSITE[seats.wall] : "top", "top"], aligns: ["center"] });
      } else if (/gym|yoga/i.test(name)) {
        add({ id: "treadmill", walls: ["left", "right", "top"], aligns: ["start", "end"] });
        add({ id: "yoga-mat", walls: ["bottom", "top"], aligns: ["center", "start"] });
      } else if (/terrace room|multipurpose/i.test(name)) {
        add({ id: "sofa-3", walls: ["bottom", "top"], aligns: ["center"] });
        add({ id: "tv-unit", walls: ["top", "bottom"], aligns: ["center"] });
      }
      break;
    }
    default:
      break;
  }
  return placed.map((p) => p.piece);
}

// ---------------------------------------------------------------- assembling a floor

export interface Starter {
  openings: Opening[];
  furniture: FurniturePiece[];
  doors: FtDoor[];
}

const DOOR_CATALOG: Record<FtDoor["kind"], { catalogId: string; style: string; label: string; type: "door" }> = {
  door: { catalogId: "door-single", style: "single", label: "Door", type: "door" },
  doorway: { catalogId: "door-doorway", style: "doorway", label: "Opening", type: "door" },
  toilet: { catalogId: "door-toilet", style: "single", label: "Bath Door", type: "door" },
  main: { catalogId: "door-double", style: "double", label: "Main Door", type: "door" },
  sliding: { catalogId: "door-sliding", style: "sliding", label: "Sliding Door", type: "door" },
};

export function furnishFloor(rooms: FtRoom[], opts: { top: boolean }): Starter {
  const doors = planDoors(rooms);
  const openings: Opening[] = doors.map((d) => {
    const c = DOOR_CATALOG[d.kind];
    return {
      id: newId(),
      catalogId: c.catalogId,
      type: c.type,
      style: c.style,
      label: c.label,
      x: (d.cx - d.width / 2) * PX_PER_FT,
      y: d.cy * PX_PER_FT,
      width: d.width * PX_PER_FT,
      rotation: d.rotation,
      flipY: d.flipY || undefined,
    };
  });
  for (const room of rooms) {
    for (const w of windowsFor(room, rooms, doors)) {
      const item = getCatalogItem(w.catalogId);
      openings.push({
        id: newId(),
        catalogId: w.catalogId,
        type: "window",
        style: item?.openingStyle ?? "standard",
        label: item?.name ?? "Window",
        x: (w.cx - w.width / 2) * PX_PER_FT,
        y: w.cy * PX_PER_FT,
        width: w.width * PX_PER_FT,
        rotation: w.rotation,
      });
    }
  }
  const furniture: FurniturePiece[] = [];
  for (const room of rooms) {
    const clearZones = doors.filter((d) => d.room === room.id).map((d) => d.clear);
    // a door in a neighbouring room's wall also swings into this room when it is the "other" side only for doorways; ignore
    furniture.push(...furnish(room, { top: opts.top, clearZones }));
  }
  return { openings, furniture, doors };
}
