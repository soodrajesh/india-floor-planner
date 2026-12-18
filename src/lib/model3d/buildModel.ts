import { PX_PER_FT, ROOM_PRESETS } from "@/lib/constants";
import { pointInRoom } from "@/lib/electrical/inventory";
import { openingSpan } from "@/lib/electrical/placement";
import { rotatePoint, type Point } from "@/lib/geometry/transform";
import { CELL, cellAt, decompose, dominantAngle, makeFrame, rasterize, sideRuns, toWorldFt, type Rect, type Side } from "./footprint";
import { prism, quad, Soup, tri, type Pt, type Surface } from "./soup";
import type { FloorPlan, Opening, Project, Room } from "@/lib/types";

/** Metres are awkward for Indian plans; the model is in feet like the drawing. */
export const FLOOR_H = 10;
export const SLAB_T = 0.5;
export const WALL_T = 8 / PX_PER_FT;
const PARAPET_H = 2.5;
const RAIL_H = 3;
const EAVE = 1.5;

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

export interface ModelOptions {
  /** How many floors from the bottom to build. Default all. */
  floors?: number;
  /** Build the roof on the top floor shown. Default true; off gives a cutaway. */
  roof?: boolean;
}

export interface Model3D {
  surfaces: Surface[];
  bounds: { min: [number, number, number]; max: [number, number, number] };
  info: { floors: number; floorsTotal: number; roofSections: number; height: number };
}

const ft = (px: number) => px / PX_PER_FT;
type Wall = "top" | "right" | "bottom" | "left";
const WALLS: Wall[] = ["top", "right", "bottom", "left"];
const NO_WALL: Room["type"][] = ["balcony", "terrace"];

/** Door and window heights above the floor, by opening style. */
function openingBand(o: Opening, wallH: number): { bottom: number; top: number } {
  if (o.type === "door") return { bottom: 0, top: Math.min(o.style === "main-gate" ? 8 : 7, wallH - 0.3) };
  const band = o.style === "ventilator" ? { bottom: 6.2, top: 8.4 } : o.style === "french" ? { bottom: 0.5, top: 7.2 } : { bottom: 3, top: 7 };
  return { bottom: band.bottom, top: Math.min(band.top, wallH - 0.3) };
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

export function buildModel(project: Project, options: ModelOptions = {}): Model3D {
  const floors = [...project.floors].sort((a, b) => a.level - b.level);
  const shown = Math.max(1, Math.min(floors.length, options.floors ?? floors.length));
  const soup = new Soup();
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
    buildFloor(soup, floor, y, wallH, worldRect, roomColor);
  }

  let roofSections = 0;
  if (options.roof !== false) roofSections = buildRoofs(soup, project, floors.slice(0, shown));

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
  return { surfaces, bounds: { min, max }, info: { floors: shown, floorsTotal: floors.length, roofSections, height: max[1] } };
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
  for (const w of floor.walls) {
    const dx = w.x2 - w.x1;
    const dz = w.y2 - w.y1;
    const len = Math.hypot(dx, dz);
    if (len < 1) continue;
    const nx = (-dz / len) * (w.thickness / 2);
    const nz = (dx / len) * (w.thickness / 2);
    const c = [
      { x: ft(w.x1 + nx), y: ft(w.y1 + nz) },
      { x: ft(w.x2 + nx), y: ft(w.y2 + nz) },
      { x: ft(w.x2 - nx), y: ft(w.y2 - nz) },
      { x: ft(w.x1 - nx), y: ft(w.y1 - nz) },
    ];
    soup.add("wall", COLORS.wall, prism(c, y, y + wallH));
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

  floors.forEach((_, i) => {
    const here = foot[i];
    const above = foot[i + 1];
    const exposed = new Uint8Array(here.length);
    let any = false;
    for (let k = 0; k < here.length; k++) {
      if (here[k] && !(above && above[k])) {
        exposed[k] = 1;
        any = true;
      }
    }
    if (!any) return;
    const top = i * FLOOR_H + FLOOR_H - SLAB_T;
    const base = top + SLAB_T;
    const rects = decompose(exposed, frame);
    const corners = (r: Rect): Pt[] =>
      [world(fx(r.c0), fz(r.r0)), world(fx(r.c1), fz(r.r0)), world(fx(r.c1), fz(r.r1)), world(fx(r.c0), fz(r.r1))].map((p) => ({ x: p.x, y: p.y }));
    const outside = (c: number, r: number) => !cellAt(here, frame, c, r);

    for (const rect of rects) {
      // The terrace slab, which is also the ceiling under a pitched roof.
      soup.add("slab", COLORS.slab, prism(corners(rect), top, base));

      if (project.roof.style === "flat") {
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
      const eave = (side: Side) => {
        const runs = sideRuns(rect, side, outside);
        const open = runs.reduce((n, [a, b]) => n + (b - a), 0);
        const len = side === "north" || side === "south" ? rect.c1 - rect.c0 : rect.r1 - rect.r0;
        return open * 2 >= len ? EAVE : 0;
      };
      const eN = eave("north");
      const eS = eave("south");
      const eW = eave("west");
      const eE = eave("east");
      const color = project.roof.color;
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
        soup.add("roof", color, quad(P(xa, base - eN * tan, z0 - eN), P(xb, base - eN * tan, z0 - eN), P(xb, base + rise, zc), P(xa, base + rise, zc)));
        soup.add("roof", color, quad(P(xa, base + rise, zc), P(xb, base + rise, zc), P(xb, base - eS * tan, z1 + eS), P(xa, base - eS * tan, z1 + eS)));
        soup.add("gable", COLORS.gable, tri(P(x0, base, z0), P(x0, base, z1), P(x0, base + rise, zc)));
        soup.add("gable", COLORS.gable, tri(P(x1, base, z1), P(x1, base, z0), P(x1, base + rise, zc)));
      } else {
        const xc = (x0 + x1) / 2;
        const rise = ((x1 - x0) / 2) * tan;
        const za = z0 - eN;
        const zb = z1 + eS;
        soup.add("roof", color, quad(P(x0 - eW, base - eW * tan, za), P(xc, base + rise, za), P(xc, base + rise, zb), P(x0 - eW, base - eW * tan, zb)));
        soup.add("roof", color, quad(P(xc, base + rise, za), P(x1 + eE, base - eE * tan, za), P(x1 + eE, base - eE * tan, zb), P(xc, base + rise, zb)));
        soup.add("gable", COLORS.gable, tri(P(x0, base, z0), P(x1, base, z0), P(xc, base + rise, z0)));
        soup.add("gable", COLORS.gable, tri(P(x1, base, z1), P(x0, base, z1), P(xc, base + rise, z1)));
      }
    }
  });
  return sections;
}
