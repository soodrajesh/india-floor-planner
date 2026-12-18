import { newId } from "@/lib/id";
import { PX_PER_FT } from "@/lib/constants";
import { rotatePoint, type Point } from "@/lib/geometry/transform";
import { POINT_BY_KIND, pointKindOf, type PointKind } from "./points";
import type { FloorPlan, FurniturePiece, Room, RoomType } from "@/lib/types";

/** Typical point counts per room, from common Indian residential practice. A starting checklist, not a code requirement. */
export type Recipe = Partial<Record<PointKind, number>>;

export const ROOM_RECIPES: Record<RoomType, Recipe> = {
  living: { light: 3, fan: 2, ac: 1, "socket-6a": 4, "socket-16a": 1, tv: 1, switchboard: 2 },
  "master-bedroom": { light: 2, fan: 1, ac: 1, "socket-6a": 4, "socket-16a": 1, tv: 1, switchboard: 2 },
  bedroom: { light: 2, fan: 1, ac: 1, "socket-6a": 3, "socket-16a": 1, switchboard: 1 },
  kitchen: { light: 2, exhaust: 1, "socket-6a": 1, "socket-16a": 4, switchboard: 1 },
  dining: { light: 1, fan: 1, "socket-6a": 2, switchboard: 1 },
  bathroom: { light: 1, exhaust: 1, geyser: 1, switchboard: 1 },
  toilet: { light: 1, exhaust: 1, switchboard: 1 },
  pooja: { light: 1, "socket-6a": 1, switchboard: 1 },
  balcony: { light: 1, "socket-6a": 1, switchboard: 1 },
  utility: { light: 1, exhaust: 1, "socket-16a": 2, switchboard: 1 },
  study: { light: 2, fan: 1, ac: 1, "socket-6a": 4, "socket-16a": 1, switchboard: 1 },
  store: { light: 1, "socket-6a": 1, switchboard: 1 },
  foyer: { light: 1, "socket-6a": 1, bell: 1, switchboard: 1 },
  parking: { light: 1, "socket-16a": 1, switchboard: 1 },
  staircase: { light: 1, switchboard: 1 },
  terrace: { light: 1, "socket-6a": 1, switchboard: 1 },
  dress: { light: 1, "socket-6a": 1, switchboard: 1 },
  other: { light: 1, "socket-6a": 1, switchboard: 1 },
};

const WET_ROOMS: RoomType[] = ["bathroom", "toilet"];

/** Is the point inside the room, allowing for the room's rotation? */
export function pointInRoom(room: Room, p: Point, slack = 0): boolean {
  const c = { x: room.x + room.width / 2, y: room.y + room.height / 2 };
  const q = rotatePoint(p, c, -room.rotation);
  return q.x >= room.x - slack && q.x <= room.x + room.width + slack && q.y >= room.y - slack && q.y <= room.y + room.height + slack;
}

const centreOf = (p: FurniturePiece): Point => ({ x: p.x + p.width / 2, y: p.y + p.height / 2 });

/** Electrical points on a floor, each with its kind and the room it sits in (null when outside every room). */
export function floorPoints(floor: FloorPlan): Array<{ piece: FurniturePiece; kind: PointKind; roomId: string | null }> {
  const out: Array<{ piece: FurniturePiece; kind: PointKind; roomId: string | null }> = [];
  for (const piece of floor.furniture) {
    const kind = pointKindOf(piece.catalogId);
    if (!kind) continue;
    const c = centreOf(piece);
    // Smallest containing room wins, so a point in a pooja nook inside a hall counts for the nook.
    const room = floor.rooms
      .filter((r) => pointInRoom(r, c))
      .sort((a, b) => a.width * a.height - b.width * b.height)[0];
    out.push({ piece, kind, roomId: room?.id ?? null });
  }
  return out;
}

export interface RoomWiringRow {
  roomId: string;
  roomName: string;
  roomType: RoomType;
  counts: Partial<Record<PointKind, number>>;
  /** Kinds the typical recipe wants that are below target, with how many are missing. */
  missing: Array<{ kind: PointKind; short: number }>;
  warnings: string[];
}

export interface CircuitLine {
  name: string;
  breaker: string;
  wire: string;
  points: number;
}

export interface WiringReport {
  rows: RoomWiringRow[];
  totals: Partial<Record<PointKind, number>>;
  /** Points not inside any room (outdoor, or a room not drawn). */
  unassigned: number;
  circuits: CircuitLine[];
  notes: string[];
}

/** Lighting circuit: at most 10 points (lights, fans, 6 A sockets). Power: at most 2 sockets per 16 A circuit, the conservative rule in older IS 732 guidance. */
export const LIGHTING_POINTS_PER_CIRCUIT = 10;
export const POWER_SOCKETS_PER_CIRCUIT = 2;

export function wiringReport(floor: FloorPlan, projectHasDb = true): WiringReport {
  const points = floorPoints(floor);
  const totals: WiringReport["totals"] = {};
  for (const p of points) totals[p.kind] = (totals[p.kind] ?? 0) + 1;

  const rows: RoomWiringRow[] = floor.rooms.map((room) => {
    const counts: RoomWiringRow["counts"] = {};
    for (const p of points) if (p.roomId === room.id) counts[p.kind] = (counts[p.kind] ?? 0) + 1;
    const recipe = ROOM_RECIPES[room.type] ?? {};
    const missing = (Object.entries(recipe) as Array<[PointKind, number]>)
      .map(([kind, want]) => ({ kind, short: want - (counts[kind] ?? 0) }))
      .filter((m) => m.short > 0);
    const warnings: string[] = [];
    if (!counts.light && !counts.fan) warnings.push("No light or fan point");
    if (WET_ROOMS.includes(room.type)) {
      if ((counts["socket-6a"] ?? 0) + (counts["socket-16a"] ?? 0) > 0) warnings.push("Socket in a wet area: keep it outside the shower zone, on an RCCB, with a splash cover");
      if (!counts.exhaust) warnings.push("No exhaust fan point");
    }
    if (room.type === "kitchen" && !(counts["socket-16a"] ?? 0)) warnings.push("Kitchen needs 16 A sockets for fridge, microwave and mixer");
    return { roomId: room.id, roomName: room.name, roomType: room.type, counts, missing, warnings };
  });

  const n = (k: PointKind) => totals[k] ?? 0;
  const lightingPoints = n("light") + n("wall-light") + n("fan") + n("exhaust") + n("socket-6a");
  const circuits: CircuitLine[] = [];
  const lightingCircuits = Math.ceil(lightingPoints / LIGHTING_POINTS_PER_CIRCUIT);
  if (lightingCircuits) circuits.push({ name: `Lighting and fans (${lightingCircuits} circuit${lightingCircuits > 1 ? "s" : ""})`, breaker: "6 A or 10 A MCB", wire: "1.5 mm² copper", points: lightingPoints });
  const powerCircuits = Math.ceil(n("socket-16a") / POWER_SOCKETS_PER_CIRCUIT);
  if (powerCircuits) circuits.push({ name: `16 A power sockets (${powerCircuits} circuit${powerCircuits > 1 ? "s" : ""})`, breaker: "16 A MCB", wire: "2.5 mm² copper", points: n("socket-16a") });
  if (n("ac")) circuits.push({ name: `AC (${n("ac")} dedicated)`, breaker: "20 to 32 A MCB by tonnage", wire: "4 mm² copper", points: n("ac") });
  if (n("geyser")) circuits.push({ name: `Geyser (${n("geyser")} dedicated)`, breaker: "16 to 25 A MCB", wire: "4 mm² copper", points: n("geyser") });

  const notes: string[] = [];
  if (!n("db") && !projectHasDb) notes.push("No distribution board (DB) placed yet. Put it near the entrance, away from kitchen and bathroom walls.");
  if (points.length) notes.push("Fit a 30 mA RCCB at the DB. Use copper wire with earthing on every socket. Ratings here are typical; a licensed electrician must confirm the design against IS 732 and your DISCOM rules.");

  return { rows, totals, unassigned: points.filter((p) => !p.roomId).length, circuits, notes };
}

const ft = (n: number) => n * PX_PER_FT;
const WALL_INSET = ft(0.3);

/** Distribute `count` evenly along [start, end]. */
function spread(start: number, end: number, count: number): number[] {
  return Array.from({ length: count }, (_, i) => start + ((end - start) * (i + 1)) / (count + 1));
}

/**
 * Points to add so every room reaches its typical recipe. Existing points count, so running it twice adds nothing.
 * Ceiling points go on a grid; wall points go around the inner edge (switch boards next to the door side,
 * AC on the top wall, heavy sockets on the bottom wall). Positions are returned in plan pixels.
 */
export function suggestPoints(floor: FloorPlan, projectHasDb = false): FurniturePiece[] {
  const existing = wiringReport(floor, true);
  const added: FurniturePiece[] = [];

  const make = (kind: PointKind, centre: Point, room: Room, rotation: number): FurniturePiece => {
    const def = POINT_BY_KIND.get(kind)!;
    const w = ft(def.widthFt);
    const h = ft(def.heightFt);
    const rc = { x: room.x + room.width / 2, y: room.y + room.height / 2 };
    const p = rotatePoint(centre, rc, room.rotation);
    return { id: newId(), catalogId: def.catalogId, name: def.name, x: p.x - w / 2, y: p.y - h / 2, width: w, height: h, rotation: (room.rotation + rotation) % 360, fill: "#ffffff" };
  };

  for (const row of existing.rows) {
    const room = floor.rooms.find((r) => r.id === row.roomId)!;
    if (room.width < ft(3) || room.height < ft(3)) continue;
    const need = Object.fromEntries(row.missing.map((m) => [m.kind, m.short])) as Record<string, number>;
    const left = room.x + WALL_INSET;
    const right = room.x + room.width - WALL_INSET;
    const top = room.y + WALL_INSET;
    const bottom = room.y + room.height - WALL_INSET;

    // Ceiling points on a grid across the room.
    const ceiling: PointKind[] = [];
    for (const kind of ["light", "fan"] as const) for (let i = 0; i < (need[kind] ?? 0); i++) ceiling.push(kind);
    const cols = Math.max(1, Math.ceil(Math.sqrt((ceiling.length * room.width) / room.height)));
    const rowsN = Math.max(1, Math.ceil(ceiling.length / cols));
    ceiling.forEach((kind, i) => {
      const col = i % cols;
      const r = Math.floor(i / cols);
      const x = room.x + (room.width * (col + 1)) / (cols + 1);
      const y = room.y + (room.height * (r + 1)) / (rowsN + 1);
      // Lights and fans in the same spot would overlap; push fans slightly off when sharing a cell.
      added.push(make(kind, { x: x + (kind === "fan" ? ft(0.9) : 0), y }, room, 0));
    });

    // Wall points. Top wall: AC, exhaust, TV. Bottom wall: 16 A sockets. Left and right: 6 A sockets. Left-bottom corner: switch boards.
    const topKinds: PointKind[] = [];
    for (const kind of ["ac", "exhaust", "tv", "geyser"] as const) for (let i = 0; i < (need[kind] ?? 0); i++) topKinds.push(kind);
    spread(left, right, topKinds.length).forEach((x, i) => added.push(make(topKinds[i], { x, y: top }, room, 0)));

    const s16 = need["socket-16a"] ?? 0;
    spread(left, right, s16).forEach((x) => added.push(make("socket-16a", { x, y: bottom }, room, 180)));

    const s6 = need["socket-6a"] ?? 0;
    const leftCount = Math.ceil(s6 / 2);
    spread(top, bottom, leftCount).forEach((y) => added.push(make("socket-6a", { x: left, y }, room, 270)));
    spread(top, bottom, s6 - leftCount).forEach((y) => added.push(make("socket-6a", { x: right, y }, room, 90)));

    const sb = need.switchboard ?? 0;
    for (let i = 0; i < sb; i++) added.push(make("switchboard", { x: left + ft(1.2) + i * ft(1.6), y: bottom }, room, 180));
    if (need.bell) added.push(make("bell", { x: right, y: bottom }, room, 90));
    if (need["wall-light"]) spread(left, right, need["wall-light"]).forEach((x) => added.push(make("wall-light", { x, y: top }, room, 0)));
  }

  // One DB for the whole home, beside the first entrance-like room.
  if (!projectHasDb && !existing.totals.db) {
    const host = floor.rooms.find((r) => r.type === "foyer") ?? floor.rooms.find((r) => r.type === "living") ?? floor.rooms[0];
    if (host) added.push(make("db", { x: host.x + WALL_INSET + ft(0.6), y: host.y + WALL_INSET }, host, 0));
  }
  return added;
}

export function wiringCsv(floors: FloorPlan[]): string {
  const cell = (v: string | number) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const kinds = [...POINT_BY_KIND.values()];
  const lines = [["Floor", "Room", ...kinds.map((k) => k.label)].map(cell).join(",")];
  for (const floor of floors) {
    const report = wiringReport(floor, true);
    for (const row of report.rows) lines.push([floor.name, row.roomName, ...kinds.map((k) => row.counts[k.kind] ?? 0)].map(cell).join(","));
    lines.push([floor.name, "Total", ...kinds.map((k) => report.totals[k.kind] ?? 0)].map(cell).join(","));
  }
  return lines.join("\n");
}
