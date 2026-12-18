import { PX_PER_FT, ROOM_PRESETS } from "@/lib/constants";
import { pointInRoom } from "@/lib/electrical/inventory";
import { openingSpan } from "@/lib/electrical/placement";
import { rotatePoint, type Point } from "@/lib/geometry/transform";
import { CELL, cellAt, decompose, dominantAngle, makeFrame, rasterize, sideRuns, toWorldFt, type Rect, type Side } from "./footprint";
import { buildObjects, buildWiring, type Decal } from "./objects";
import { structureLayout, type Structure } from "@/lib/structure/layout";
import { prism, quad, Soup, tri, type Pt, type Surface } from "./soup";
import type { FloorPlan, Opening, Project, Room, RoofMaterial, RoofStyle } from "@/lib/types";

/** Metres are awkward for Indian plans; the model is in feet like the drawing. */
export const FLOOR_H = 10;
export const SLAB_T = 0.5;
export const WALL_T = 8 / PX_PER_FT;
const PARAPET_H = 2.5;
const RAIL_H = 3;
const EAVE = 1.5;
/** Stone-slate roofs overhang more, to throw snow and rain clear of the walls. */
const SLATE_EAVE = 2.2;
/** Height of one course of slates along the slope, in feet. */
const COURSE = 1.0;

function mixHex(a: string, b: string, t: number): string {
  const x = parseInt(a.slice(1), 16);
  const y = parseInt(b.slice(1), 16);
  const ch = (sh: number) => Math.round(((x >> sh) & 255) * (1 - t) + ((y >> sh) & 255) * t);
  return `#${[ch(16), ch(8), ch(0)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => c(v).toString(16).padStart(2, "0")).join("")}`;
}

type V3 = [number, number, number];
const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/**
 * One roof plane given by its four corners in order (a, b, c, d), where the eave and ridge lines run a-b and d-c when `lines` is "ab",
 * or a-d and b-c when it is "ad". Tin is a single sheet. Slate is laid in courses: alternate tones, with a darker shadow line under each course.
 */
function roofPlane(soup: Soup, material: string, color: string, a: V3, b: V3, c: V3, d: V3, lines: "ab" | "ad"): void {
  if (material !== "slate") {
    soup.add("roof", color, quad(a, b, c, d));
    return;
  }
  // p0..p1 is one boundary line of the course band and q0..q1 the opposite one; progress t goes from the p line to the q line, s along them.
  const [p0, p1, q0, q1] = lines === "ab" ? [a, b, d, c] : [a, d, b, c];
  const dist = (u: V3, v: V3) => Math.hypot(v[0] - u[0], v[1] - u[1], v[2] - u[2]);
  const slope = dist(lerp(p0, p1, 0.5), lerp(q0, q1, 0.5));
  const run = dist(lerp(p0, q0, 0.5), lerp(p1, q1, 0.5));
  const n = Math.max(2, Math.round(slope / COURSE));
  const lowIsP = p0[1] + p1[1] <= q0[1] + q1[1];
  const at = (t: number, s: number): V3 => lerp(lerp(p0, q0, t), lerp(p1, q1, t), s);
  const lift = (v: V3, dy: number): V3 => [v[0], v[1] + dy, v[2]];
  const quadAt = (t0: number, t1: number, s0: number, s1: number, dy: number) => {
    const A = lift(at(t0, s0), dy);
    const B = lift(at(t0, s1), dy);
    const C = lift(at(t1, s1), dy);
    const D = lift(at(t1, s0), dy);
    return lines === "ab" ? quad(A, B, C, D) : quad(A, D, C, B);
  };
  // Dark bed under everything, so the gaps between slabs read as joints.
  soup.add("roof", shade(color, 0.45), quadAt(0, 1, 0, 1, -0.03));
  // Natural slate is cut by hand: slabs of uneven width and tone, joints staggered course to course.
  const rnd = (i: number, j: number) => {
    const x = Math.sin(i * 127.1 + j * 311.7 + 17.3) * 43758.5453;
    return x - Math.floor(x);
  };
  const gapS = 0.03 / Math.max(run, 1);
  for (let k = 0; k < n; k++) {
    const t0 = k / n;
    const t1 = (k + 1) / n;
    // A little overlap with the course below: the lower part of each course is the shadowed butt edge.
    const butt = 0.14 + 0.14 * rnd(k, 99);
    const split = lowIsP ? t0 + (t1 - t0) * butt : t1 - (t1 - t0) * butt;
    let s = -rnd(k, 7) * (2.2 / Math.max(run, 1));
    let i = 0;
    while (s < 1) {
      const w = (1.5 + 1.6 * rnd(k, i + 3)) / Math.max(run, 1);
      const s0 = Math.max(0, s) + gapS;
      const s1 = Math.min(1, s + w) - gapS;
      s += w;
      i++;
      if (s1 - s0 < gapS) continue;
      const tone = 0.88 + 0.24 * rnd(k, i + 41);
      let col = shade(color, tone);
      // An occasional slab with a rusty, weathered cast, as in old hill roofs.
      if (rnd(k, i + 83) > 0.93) col = mixHex(col, "#8a6a4c", 0.35);
      const dy = 0.01 + 0.02 * rnd(k, i + 5);
      const body = lowIsP ? [split, t1] : [t0, split];
      const edge = lowIsP ? [t0, split] : [split, t1];
      soup.add("roof", col, quadAt(body[0], body[1], s0, s1, dy));
      soup.add("roof", shade(col, 0.72), quadAt(edge[0], edge[1], s0, s1, dy));
    }
  }
}

const COLORS = {
  wall: "#f1ebe0",
  slab: "#bdb8ad",
  glass: "#9ec9e2",
  door: "#7a4a2b",
  rail: "#2b2f36",
  sill: "#d9d3c5",
  parapet: "#e3ddd0",
  gable: "#f1ebe0",
};

/** How much wall to build: all of it, waist-high so rooms and furniture can be seen, or just thin outlines of the plan. */
export type WallMode = "full" | "cutaway" | "plan";
const CUT_H = 3.5;
const PLAN_H = 0.25;
/** Ceiling fixtures and wiring in the cut-away modes sit on one plane just above the wall tops, like a reflected ceiling plan. */
const CUT_CEILING = 4.5;

export interface ModelOptions {
  /** Default "full". Cut-away and plan modes leave the roof off. */
  walls?: WallMode;
  /** How many floors from the bottom to build. Default all. */
  floors?: number;
  /** Build the roof on the top floor shown. Default true; off gives a cutaway. */
  roof?: boolean;
  /** Furniture and fixtures. Default: the plan's Furniture layer. */
  furniture?: boolean;
  /** Electrical points and the switch-to-light wiring runs. Default: the plan's Wiring layer. */
  wiring?: boolean;
  /** Columns and beams (indicative), drawn through the walls. Default false. `structure` turns both on; `columns` and `beams` choose one. */
  structure?: boolean;
  columns?: boolean;
  beams?: boolean;
  /** Shorthand: false turns furniture and wiring both off. */
  objects?: boolean;
}

export interface Model3D {
  surfaces: Surface[];
  /** Plan-symbol pictures to lay on top of objects; the renderer turns them into textured quads. */
  decals: Decal[];
  structure: Structure | null;
  bounds: { min: [number, number, number]; max: [number, number, number] };
  info: { floors: number; floorsTotal: number; roofSections: number; objects: number; wireRuns: number; height: number };
}

const ft = (px: number) => px / PX_PER_FT;
type Wall = "top" | "right" | "bottom" | "left";
const WALLS: Wall[] = ["top", "right", "bottom", "left"];
const NO_WALL: Room["type"][] = ["balcony", "terrace"];

/** Door and window heights above the floor, by opening style. */
function openingBand(o: Opening, wallH: number): { bottom: number; top: number } {
  if (o.type === "door") return { bottom: 0, top: Math.min(o.style === "main-gate" ? 8 : 7, wallH - 0.3) };
  const band = o.style === "ventilator" ? { bottom: 6.2, top: 8.4 } : o.style === "french" ? { bottom: 0.5, top: 7.2 } : { bottom: 3, top: 7 };
  // On a lowered wall the band is squeezed to fit, never inverted.
  const top = Math.min(band.top, wallH - 0.3);
  return { bottom: Math.min(band.bottom, Math.max(0, top - 0.8)), top };
}

/** One side of a room as a segment in plan px. */
function sideSegment(room: Room, side: Wall): [Point, Point] {
  const { x, y, width: w, height: h } = room;
  const rc = { x: x + w / 2, y: y + h / 2 };
  const [a, b] = side === "top" ? [{ x, y }, { x: x + w, y }] : side === "bottom" ? [{ x, y: y + h }, { x: x + w, y: y + h }] : side === "left" ? [{ x, y }, { x, y: y + h }] : [{ x: x + w, y }, { x: x + w, y: y + h }];
  return [rotatePoint(a, rc, room.rotation), rotatePoint(b, rc, room.rotation)];
}

/** Two sides are the same wall when they run along the same line and overlap. */
function sameWall(p: [Point, Point], q: [Point, Point]): boolean {
  const len = Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y);
  if (len < 1) return false;
  const ux = (p[1].x - p[0].x) / len;
  const uy = (p[1].y - p[0].y) / len;
  const across = (r: Point) => Math.abs((r.x - p[0].x) * uy - (r.y - p[0].y) * ux);
  if (across(q[0]) > 10 || across(q[1]) > 10) return false;
  const t = (r: Point) => (r.x - p[0].x) * ux + (r.y - p[0].y) * uy;
  const [lo, hi] = [Math.min(t(q[0]), t(q[1])), Math.max(t(q[0]), t(q[1]))];
  return Math.min(hi, len) - Math.max(lo, 0) > 12;
}

/** A side has no wall when its room opens it, or a neighbour opens the same wall. */
function sideOpen(room: Room, side: Wall, rooms: Room[]): boolean {
  if (room.openSides?.includes(side)) return true;
  if (!rooms.some((r) => r !== room && r.openSides?.length)) return false;
  const mine = sideSegment(room, side);
  return rooms.some((r) => r !== room && r.openSides?.some((s) => sameWall(mine, sideSegment(r, s))));
}

function externalEdge(room: Room, wall: Wall, rooms: Room[]): boolean {
  const rc = { x: room.x + room.width / 2, y: room.y + room.height / 2 };
  let outside = 0;
  for (const f of [0.25, 0.5, 0.75]) {
    const d = 12;
    const p: Point =
      wall === "top" ? { x: room.x + room.width * f, y: room.y - d } : wall === "bottom" ? { x: room.x + room.width * f, y: room.y + room.height + d } : wall === "left" ? { x: room.x - d, y: room.y + room.height * f } : { x: room.x + room.width + d, y: room.y + room.height * f };
    const world = rotatePoint(p, rc, room.rotation);
    if (!rooms.some((r) => r.id !== room.id && pointInRoom(r, world))) outside++;
  }
  return outside >= 2;
}

/** The roof style over a floor's open rooms: its own choice, else the top floor follows the project style and lower floors stay flat. */
export function roofStyleFor(project: Pick<Project, "roof" | "floors">, floorId: string): RoofStyle {
  const sorted = [...project.floors].sort((a, b) => a.level - b.level);
  const set = project.roof.floors?.[floorId];
  if (set) return set;
  return sorted[sorted.length - 1]?.id === floorId ? project.roof.style : "flat";
}

/** The material of a floor's sloped roof: its own choice, else the project default. */
export function roofMaterialFor(project: Pick<Project, "roof">, floorId: string): RoofMaterial {
  return project.roof.materials?.[floorId] ?? project.roof.material;
}

const ROOFTOP_GEAR = /water-tank|solar-water|rainwater-tank/;
const OUTDOOR_EXTRAS = /planter|plant|tree|clothes|garden|bench|swing/;

/** A room left as "Room" that only holds rooftop gear (water tanks, solar heater) is an open terrace, not a covered room. */
function withTerraces(floor: FloorPlan): FloorPlan {
  if (!floor.rooms.some((r) => r.type === "other")) return floor;
  return {
    ...floor,
    rooms: floor.rooms.map((r) => {
      if (r.type !== "other") return r;
      const inside = floor.furniture.filter((f) => pointInRoom(r, { x: f.x + f.width / 2, y: f.y + f.height / 2 }));
      const gear = inside.filter((f) => ROOFTOP_GEAR.test(f.catalogId));
      // Plants, clothes lines and the like belong on a terrace too; electrical points don't count either way.
      const others = inside.filter((f) => !ROOFTOP_GEAR.test(f.catalogId) && !OUTDOOR_EXTRAS.test(f.catalogId) && !/^(light|fan|switch|socket|db-|ac-point)/.test(f.catalogId));
      return gear.length && !others.length ? { ...r, type: "terrace" as const } : r;
    }),
  };
}

export function buildModel(project: Project, options: ModelOptions = {}): Model3D {
  project = { ...project, floors: project.floors.map(withTerraces) };
  const floors = [...project.floors].sort((a, b) => a.level - b.level);
  const shown = Math.max(1, Math.min(floors.length, options.floors ?? floors.length));
  const soup = new Soup();
  const mode = options.walls ?? "full";
  let objectCount = 0;
  let wireRuns = 0;
  const decals: Decal[] = [];
  const roomColor = (room: Room) => room.fill ?? ROOM_PRESETS.find((p) => p.type === room.type)?.color ?? "#e5e7eb";

  /** Local (room-axis) plan rectangle in px to four world corners in feet. */
  const worldRect = (room: Room, x0: number, z0: number, x1: number, z1: number): Pt[] => {
    const rc = { x: room.x + room.width / 2, y: room.y + room.height / 2 };
    return [
      { x: x0, y: z0 },
      { x: x1, y: z0 },
      { x: x1, y: z1 },
      { x: x0, y: z1 },
    ].map((p) => {
      const w = rotatePoint(p, rc, room.rotation);
      return { x: ft(w.x), y: ft(w.y) };
    });
  };

  for (let i = 0; i < shown; i++) {
    const floor = floors[i];
    const y = i * FLOOR_H;
    const wallTop = y + FLOOR_H - SLAB_T;
    const wallH = wallTop - y;
    const cut = mode === "cutaway" ? CUT_H : mode === "plan" ? PLAN_H : null;
    // Thin outlines have no room for doors and windows, so leave them out there.
    buildFloor(soup, cut !== null && cut < 2 ? { ...floor, openings: [] } : floor, y, cut ?? wallH, worldRect, roomColor);
    const ceilH = cut !== null ? CUT_CEILING : wallH;
    const layers = {
      furniture: options.objects !== false && (options.furniture ?? project.layers.furniture),
      wiring: options.objects !== false && (options.wiring ?? project.layers.wiring),
    };
    objectCount += buildObjects(soup, floor, y + 0.02, ceilH, layers, decals, cut !== null);
    if (layers.wiring) wireRuns += buildWiring(soup, floor, y + 0.02, ceilH, cut !== null);
  }

  let structure: Structure | null = null;
  const showColumns = options.columns ?? options.structure ?? false;
  const showBeams = options.beams ?? options.structure ?? false;
  if (showColumns || showBeams) {
    structure = structureLayout(project);
    buildFrame(soup, structure, shown, showColumns, showBeams);
  }

  let roofSections = 0;
  if (options.roof !== false && mode === "full") roofSections = buildRoofs(soup, project, floors.slice(0, shown));

  const surfaces = soup.surfaces();
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const s of surfaces) {
    for (let k = 0; k < s.positions.length; k += 3) {
      for (let a = 0; a < 3; a++) {
        min[a] = Math.min(min[a], s.positions[k + a]);
        max[a] = Math.max(max[a], s.positions[k + a]);
      }
    }
  }
  if (!Number.isFinite(min[0])) {
    min.fill(0);
    max.fill(0);
  }
  return { surfaces, decals, structure, bounds: { min, max }, info: { floors: shown, floorsTotal: floors.length, roofSections, objects: objectCount, wireRuns, height: max[1] } };
}

function buildFloor(
  soup: Soup,
  floor: FloorPlan,
  y: number,
  wallH: number,
  worldRect: (room: Room, x0: number, z0: number, x1: number, z1: number) => Pt[],
  roomColor: (room: Room) => string,
): void {
  const t = WALL_T * PX_PER_FT; // thickness in px, for the local arithmetic
  for (const room of floor.rooms) {
    // Slab under the room, running under the walls, with the room's own colour on the floor face.
    const slab = worldRect(room, room.x - t / 2, room.y - t / 2, room.x + room.width + t / 2, room.y + room.height + t / 2);
    soup.add("slab", COLORS.slab, prism(slab, y - SLAB_T, y));
    const inner = worldRect(room, room.x, room.y, room.x + room.width, room.y + room.height);
    soup.add("floor", roomColor(room), quad([inner[0].x, y + 0.01, inner[0].y], [inner[1].x, y + 0.01, inner[1].y], [inner[2].x, y + 0.01, inner[2].y], [inner[3].x, y + 0.01, inner[3].y]));

    const rc = { x: room.x + room.width / 2, y: room.y + room.height / 2 };
    const open = NO_WALL.includes(room.type);
    for (const wall of WALLS) {
      const horizontal = wall === "top" || wall === "bottom";
      const fixed = wall === "top" ? room.y : wall === "bottom" ? room.y + room.height : wall === "left" ? room.x : room.x + room.width;
      const s = horizontal ? room.x : room.y;
      const e = horizontal ? room.x + room.width : room.y + room.height;
      const external = externalEdge(room, wall, floor.rooms);

      /** A box along this edge from t0 to t1 (px) and across it from p0 to p1 (px from the edge line). */
      const box = (t0: number, t1: number, y0: number, y1: number, p0: number, p1: number) => {
        if (t1 - t0 < 0.05 || y1 - y0 < 0.01) return [];
        const c = horizontal ? worldRect(room, t0, fixed + p0, t1, fixed + p1) : worldRect(room, fixed + p0, t0, fixed + p1, t1);
        return prism(c, y0, y1);
      };

      if (open && external) {
        // Balcony or terrace edge: a low curb, a top rail and posts instead of a wall.
        soup.add("wall", COLORS.wall, box(s - t / 2, e + t / 2, y, y + 1, -t / 2, t / 2));
        soup.add("rail", COLORS.rail, box(s - t / 2, e + t / 2, y + RAIL_H, y + RAIL_H + 0.15, -t / 2, t / 2));
        const posts = Math.max(1, Math.round((e - s) / (3 * PX_PER_FT)));
        for (let k = 0; k <= posts; k++) {
          const at = s + ((e - s) * k) / posts;
          soup.add("post", COLORS.rail, box(at - 1.5, at + 1.5, y + 1, y + RAIL_H, -1.5, 1.5));
        }
        continue;
      }
      if (room.type === "parking" && external) continue;
      if (sideOpen(room, wall, floor.rooms)) continue;

      // Openings on this edge, as cuts in px along the edge.
      const cuts = floor.openings
        .map((o) => ({ o, span: openingSpan(room, rc, o) }))
        .filter((c): c is { o: Opening; span: { wall: Wall; span: [number, number] } } => c.span !== null && c.span.wall === wall)
        .map((c) => ({ o: c.o, a: Math.max(s, c.span.span[0]), b: Math.min(e, c.span.span[1]) }))
        .filter((c) => c.b - c.a > 2)
        .sort((p, q) => p.a - q.a);

      let cursor = s - t / 2;
      for (const cut of cuts) {
        if (cut.a < cursor) continue;
        soup.add("wall", COLORS.wall, box(cursor, cut.a, y, y + wallH, -t / 2, t / 2));
        const band = openingBand(cut.o, wallH);
        soup.add("wall", COLORS.wall, box(cut.a, cut.b, y + band.top, y + wallH, -t / 2, t / 2));
        if (cut.o.type === "window") {
          soup.add("wall", COLORS.wall, box(cut.a, cut.b, y, y + band.bottom, -t / 2, t / 2));
          soup.add("glass", COLORS.glass, box(cut.a, cut.b, y + band.bottom, y + band.top, -1, 1), 0.35);
          soup.add("wall", COLORS.sill, box(cut.a - 2, cut.b + 2, y + band.bottom - 0.15, y + band.bottom, -t / 2 - 3, t / 2 + 3));
        } else if (external && cut.o.style !== "doorway") {
          soup.add("door", COLORS.door, box(cut.a, cut.b, y, y + band.top, -2, 2));
        }
        cursor = cut.b;
      }
      soup.add("wall", COLORS.wall, box(cursor, e + t / 2, y, y + wallH, -t / 2, t / 2));
    }
    if (room.type === "parking") {
      for (const [cx, cz] of [
        [room.x, room.y],
        [room.x + room.width, room.y],
        [room.x + room.width, room.y + room.height],
        [room.x, room.y + room.height],
      ]) {
        soup.add("post", COLORS.wall, prism(worldRect(room, cx - t, cz - t, cx + t, cz + t), y, y + wallH));
      }
    }
  }
  // Openings a room edge already built (cut, glass and door). Drawn walls only cut those, and build the rest themselves.
  const claimed = new Set<string>();
  for (const room of floor.rooms) {
    const rc = { x: room.x + room.width / 2, y: room.y + room.height / 2 };
    for (const o of floor.openings) if (openingSpan(room, rc, o)) claimed.add(o.id);
  }
  for (const w of floor.walls) {
    const dx = w.x2 - w.x1;
    const dz = w.y2 - w.y1;
    const len = Math.hypot(dx, dz);
    if (len < 1) continue;
    const ux = dx / len;
    const uz = dz / len;
    /** A box along this wall from t0 to t1 (px from its start) and across it from p0 to p1 (px from its centre line). */
    const seg = (t0: number, t1: number, y0: number, y1: number, p0: number, p1: number) => {
      if (t1 - t0 < 0.05 || y1 - y0 < 0.01) return [];
      const at = (t: number, p: number) => ({ x: ft(w.x1 + ux * t - uz * p), y: ft(w.y1 + uz * t + ux * p) });
      return prism([at(t0, p0), at(t1, p0), at(t1, p1), at(t0, p1)], y0, y1);
    };
    // A wall drawn only around an open terrace is a parapet, not a room wall.
    const mid = { x: (w.x1 + w.x2) / 2, y: (w.y1 + w.y2) / 2 };
    const roomed = floor.rooms.filter((r) => !NO_WALL.includes(r.type) && pointInRoom(r, mid, 10));
    const terraced = floor.rooms.some((r) => r.type === "terrace" && pointInRoom(r, mid, 10));
    const h = terraced && !roomed.length ? Math.min(wallH, 3.5) : wallH;
    const half = w.thickness / 2;
    const tol = Math.max(ft(0.6), half + 2);
    const cuts: Array<{ o: Opening; a: number; b: number }> = [];
    for (const o of floor.openings) {
      const c = { x: o.x + o.width / 2, y: o.y };
      const h = o.width / 2;
      const ends = [rotatePoint({ x: c.x - h, y: c.y }, c, o.rotation), rotatePoint({ x: c.x + h, y: c.y }, c, o.rotation)];
      const local = ends.map((q) => ({ t: (q.x - w.x1) * ux + (q.y - w.y1) * uz, d: Math.abs(-(q.x - w.x1) * uz + (q.y - w.y1) * ux) }));
      if (local.some((q) => q.d > tol)) continue;
      const a = Math.max(0, Math.min(local[0].t, local[1].t));
      const b = Math.min(len, Math.max(local[0].t, local[1].t));
      if (b - a > 2) cuts.push({ o, a, b });
    }
    cuts.sort((p, q) => p.a - q.a);
    let cursor = 0;
    for (const cut of cuts) {
      if (cut.a < cursor) continue;
      soup.add("wall", COLORS.wall, seg(cursor, cut.a, y, y + h, -half, half));
      const band = openingBand(cut.o, h);
      soup.add("wall", COLORS.wall, seg(cut.a, cut.b, y + band.top, y + h, -half, half));
      const mine = !claimed.has(cut.o.id);
      if (cut.o.type === "window") {
        soup.add("wall", COLORS.wall, seg(cut.a, cut.b, y, y + band.bottom, -half, half));
        if (mine) {
          soup.add("glass", COLORS.glass, seg(cut.a, cut.b, y + band.bottom, y + band.top, -1, 1), 0.35);
          soup.add("wall", COLORS.sill, seg(cut.a - 2, cut.b + 2, y + band.bottom - 0.15, y + band.bottom, -half - 3, half + 3));
        }
      } else if (mine && cut.o.style !== "doorway") {
        soup.add("door", COLORS.door, seg(cut.a, cut.b, y, y + band.top, -2, 2));
      }
      cursor = cut.b;
    }
    soup.add("wall", COLORS.wall, seg(cursor, len, y, y + h, -half, half));
  }
}

/** Roofs and terrace slabs for every part of a floor that has no floor above it. Returns how many roof sections were built. */
function buildRoofs(soup: Soup, project: Project, floors: FloorPlan[]): number {
  const roofRooms = (f: FloorPlan) => f.rooms.filter((r) => !NO_WALL.includes(r.type));
  const all = floors.flatMap((f) => f.rooms);
  if (!all.length) return 0;
  const frame = makeFrame(all, dominantAngle(all));
  const foot = floors.map((f) => rasterize(roofRooms(f), frame));
  let sections = 0;
  const tan = Math.tan((project.roof.pitch * Math.PI) / 180);
  const world = (x: number, z: number): Point => toWorldFt(frame, x, z);
  const fx = (c: number) => frame.ox + c * CELL;
  const fz = (r: number) => frame.oz + r * CELL;

  // Open terraces and balconies one floor up stand on this floor's roof, so that part stays a flat slab whatever the roof style.
  const openAbove = floors.map((_, i) => (floors[i + 1] ? rasterize(floors[i + 1].rooms.filter((r) => NO_WALL.includes(r.type)), frame) : null));

  floors.forEach((_, i) => {
    const here = foot[i];
    const above = foot[i + 1];
    const terrace = openAbove[i];
    const exposed = new Uint8Array(here.length);
    const underTerrace = new Uint8Array(here.length);
    let any = false;
    for (let k = 0; k < here.length; k++) {
      if (here[k] && !(above && above[k])) {
        if (terrace && terrace[k]) underTerrace[k] = 1;
        else exposed[k] = 1;
        any = true;
      }
    }
    if (!any) return;
    const top = i * FLOOR_H + FLOOR_H - SLAB_T;
    const base = top + SLAB_T;
    const flatRects = decompose(underTerrace, frame);
    const rects = decompose(exposed, frame);
    const corners = (r: Rect): Pt[] =>
      [world(fx(r.c0), fz(r.r0)), world(fx(r.c1), fz(r.r0)), world(fx(r.c1), fz(r.r1)), world(fx(r.c0), fz(r.r1))].map((p) => ({ x: p.x, y: p.y }));
    const outside = (c: number, r: number) => !cellAt(here, frame, c, r);

    for (const rect of flatRects) soup.add("slab", COLORS.slab, prism(corners(rect), top, base));

    for (const rect of rects) {
      // The terrace slab, which is also the ceiling under a pitched roof.
      soup.add("slab", COLORS.slab, prism(corners(rect), top, base));

      // A sloped roof only crowns the top floor. Lower terraces stay open slabs with a parapet, so a ridge never cuts into the walls above.
      if (roofStyleFor(project, floors[i].id) === "flat") {
        sections++;
        for (const side of ["north", "south", "west", "east"] as Side[]) {
          for (const [a, b] of sideRuns(rect, side, outside)) {
            const horizontal = side === "north" || side === "south";
            const edge = horizontal ? (side === "north" ? fz(rect.r0) : fz(rect.r1)) : side === "west" ? fx(rect.c0) : fx(rect.c1);
            const lo = (horizontal ? fx(a) : fz(a)) - 0.25;
            const hi = (horizontal ? fx(b) : fz(b)) + 0.25;
            const half = 0.25;
            const pts = horizontal ? [world(lo, edge - half), world(hi, edge - half), world(hi, edge + half), world(lo, edge + half)] : [world(edge - half, lo), world(edge + half, lo), world(edge + half, hi), world(edge - half, hi)];
            soup.add("parapet", COLORS.parapet, prism(pts, base, base + PARAPET_H));
          }
        }
        continue;
      }

      sections++;
      const x0 = fx(rect.c0);
      const x1 = fx(rect.c1);
      const z0 = fz(rect.r0);
      const z1 = fz(rect.r1);
      // Eaves only where the roof meets open air; no overhang over a neighbouring roof or a taller wall.
      const material = roofMaterialFor(project, floors[i].id);
      const eave = (side: Side) => {
        const runs = sideRuns(rect, side, outside);
        const open = runs.reduce((n, [a, b]) => n + (b - a), 0);
        const len = side === "north" || side === "south" ? rect.c1 - rect.c0 : rect.r1 - rect.r0;
        return open * 2 >= len ? (material === "slate" ? SLATE_EAVE : EAVE) : 0;
      };
      const eN = eave("north");
      const eS = eave("south");
      const eW = eave("west");
      const eE = eave("east");
      const color = material === "slate" ? project.roof.slateColor : project.roof.color;
      const alongX = x1 - x0 >= z1 - z0;
      const P = (x: number, yy: number, z: number): [number, number, number] => {
        const w = world(x, z);
        return [w.x, yy, w.y];
      };
      if (alongX) {
        const zc = (z0 + z1) / 2;
        const rise = ((z1 - z0) / 2) * tan;
        const xa = x0 - eW;
        const xb = x1 + eE;
        roofPlane(soup, material, color, P(xa, base - eN * tan, z0 - eN), P(xb, base - eN * tan, z0 - eN), P(xb, base + rise, zc), P(xa, base + rise, zc), "ab");
        roofPlane(soup, material, color, P(xa, base + rise, zc), P(xb, base + rise, zc), P(xb, base - eS * tan, z1 + eS), P(xa, base - eS * tan, z1 + eS), "ab");
        soup.add("gable", COLORS.gable, tri(P(x0, base, z0), P(x0, base, z1), P(x0, base + rise, zc)));
        soup.add("gable", COLORS.gable, tri(P(x1, base, z1), P(x1, base, z0), P(x1, base + rise, zc)));
      } else {
        const xc = (x0 + x1) / 2;
        const rise = ((x1 - x0) / 2) * tan;
        const za = z0 - eN;
        const zb = z1 + eS;
        roofPlane(soup, material, color, P(x0 - eW, base - eW * tan, za), P(xc, base + rise, za), P(xc, base + rise, zb), P(x0 - eW, base - eW * tan, zb), "ad");
        roofPlane(soup, material, color, P(xc, base + rise, za), P(x1 + eE, base - eE * tan, za), P(x1 + eE, base - eE * tan, zb), P(xc, base + rise, zb), "ad");
        soup.add("gable", COLORS.gable, tri(P(x0, base, z0), P(x1, base, z0), P(xc, base + rise, z0)));
        soup.add("gable", COLORS.gable, tri(P(x1, base, z1), P(x0, base, z1), P(xc, base + rise, z1)));
      }
    }
  });
  return sections;
}

const COLUMN_COLOR = "#374151";
const BEAM_COLOR = "#d97706";

/** Columns from under each floor's slab to the slab above, and beams hanging from the slab along each wall line. */
function buildFrame(soup: Soup, s: Structure, shown: number, columns: boolean, beams: boolean): void {
  const mm = (v: number) => v / 304.8;
  for (const c of columns ? s.columns : []) {
    if (c.floor >= shown) continue;
    const y = c.floor * FLOOR_H;
    const hw = mm(c.wMM) / 2;
    const hd = mm(c.dMM) / 2;
    const centre = { x: c.x, y: c.y };
    const pts = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([dx, dz]) => {
      const r = rotatePoint({ x: dx, y: dz }, { x: 0, y: 0 }, s.angle);
      return { x: centre.x + r.x, y: centre.y + r.y };
    });
    soup.add("column", COLUMN_COLOR, prism(pts, c.floor === 0 ? -SLAB_T - 1 : y - SLAB_T, y + FLOOR_H));
  }
  for (const b of beams ? s.beams : []) {
    if (b.floor >= shown) continue;
    const top = (b.floor + 1) * FLOOR_H;
    const dx = b.b.x - b.a.x;
    const dz = b.b.y - b.a.y;
    const len = Math.hypot(dx, dz);
    if (len < 0.1) continue;
    const nx = (-dz / len) * (mm(b.widthMM) / 2);
    const nz = (dx / len) * (mm(b.widthMM) / 2);
    soup.add(
      "beam",
      BEAM_COLOR,
      prism([{ x: b.a.x + nx, y: b.a.y + nz }, { x: b.b.x + nx, y: b.b.y + nz }, { x: b.b.x - nx, y: b.b.y - nz }, { x: b.a.x - nx, y: b.a.y - nz }], top - mm(b.depthMM), top),
    );
  }
}
