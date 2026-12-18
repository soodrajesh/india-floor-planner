import { PX_PER_FT } from "@/lib/constants";
import { dbSchedule, dbScheduleCsv } from "./circuits";
import { floorPoints, pointInRoom, type FloorPoint } from "./inventory";
import { planPoints } from "./placement";
import { POINT_BY_KIND, type PointKind } from "./points";
import { recipeFor, ROOM_RECIPES, type Recipe } from "./recipes";
import type { FloorPlan, FurniturePiece, RoomType } from "@/lib/types";

export { floorPoints, pointInRoom, ROOM_RECIPES, recipeFor };
export type { Recipe, FloorPoint };

const WET_ROOMS: RoomType[] = ["bathroom", "toilet"];
const ft = (n: number) => n * PX_PER_FT;

export interface RoomWiringRow {
  roomId: string;
  roomName: string;
  roomType: RoomType;
  counts: Partial<Record<PointKind, number>>;
  /** Kinds the typical recipe wants that are below target, with how many are missing. */
  missing: Array<{ kind: PointKind; short: number }>;
  warnings: string[];
}

export interface WiringReport {
  rows: RoomWiringRow[];
  totals: Partial<Record<PointKind, number>>;
  /** Points not inside any room (outdoor, or a room not drawn). */
  unassigned: number;
  notes: string[];
}

export function wiringReport(floor: FloorPlan, projectHasDb = true): WiringReport {
  const points = floorPoints(floor);
  const totals: WiringReport["totals"] = {};
  for (const p of points) totals[p.kind] = (totals[p.kind] ?? 0) + 1;

  const rows: RoomWiringRow[] = floor.rooms.map((room) => {
    const counts: RoomWiringRow["counts"] = {};
    for (const p of points) if (p.roomId === room.id) counts[p.kind] = (counts[p.kind] ?? 0) + 1;
    const recipe = recipeFor(room);
    const missing = (Object.entries(recipe) as Array<[PointKind, number]>)
      .map(([kind, want]) => ({ kind, short: want - (counts[kind] ?? 0) }))
      .filter((m) => m.short > 0);
    const warnings: string[] = [];
    if (!counts.light && !counts.fan) warnings.push("No light or fan point");
    if (Math.min(room.width, room.height) < ft(3) && missing.length) warnings.push("Too narrow for automatic wall points. Place them by hand.");
    if (WET_ROOMS.includes(room.type)) {
      if ((counts["socket-6a"] ?? 0) + (counts["socket-16a"] ?? 0) > 0) warnings.push("Socket in a wet area: keep it outside the shower zone, on an RCCB, with a splash cover");
      if (!counts.exhaust) warnings.push("No exhaust fan point");
    }
    if (room.type === "kitchen" && !(counts["socket-16a"] ?? 0)) warnings.push("Kitchen needs 16 A sockets for fridge, microwave and mixer");
    return { roomId: room.id, roomName: room.name, roomType: room.type, counts, missing, warnings };
  });

  const n = (k: PointKind) => totals[k] ?? 0;
  const notes: string[] = [];
  if (!n("db") && !projectHasDb) notes.push("No distribution board (DB) placed yet. Put it near the entrance, away from kitchen and bathroom walls.");
  if (points.length) notes.push("Point counts follow typical Indian practice, not a code minimum. A licensed electrician must confirm the design against IS 732 and your DISCOM rules.");

  return { rows, totals, unassigned: points.filter((p) => !p.roomId).length, notes };
}

/** Kinds there is one of per home, wherever it sits. */
export const HOME_LEVEL: PointKind[] = ["db", "inverter"];

export function kindsOnFloors(floors: FloorPlan[]): Set<PointKind> {
  const set = new Set<PointKind>();
  for (const f of floors) for (const p of floorPoints(f)) set.add(p.kind);
  return set;
}

/**
 * Points to add so every room reaches its recipe, placed with the plan in mind (see placement.ts).
 * `homeHas` lists one-per-home kinds already placed on other floors; `true` means "a DB exists elsewhere".
 * Existing points count, so running it twice adds nothing.
 */
export function suggestPoints(floor: FloorPlan, homeHas: ReadonlySet<PointKind> | boolean = false): FurniturePiece[] {
  const has: ReadonlySet<PointKind> = typeof homeHas === "boolean" ? new Set<PointKind>(homeHas ? ["db", "inverter"] : []) : homeHas;
  return planPoints(
    floor,
    (room, have) => {
      const need: Partial<Record<PointKind, number>> = {};
      for (const [kind, want] of Object.entries(recipeFor(room)) as Array<[PointKind, number]>) if (want > (have[kind] ?? 0)) need[kind] = want - (have[kind] ?? 0);
      return need;
    },
    HOME_LEVEL,
    has,
  ).pieces;
}

/** Room-by-room point counts for every floor, then the whole-home DB schedule. */
export function wiringCsv(floors: FloorPlan[]): string {
  const cell = (v: string | number) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const kinds = [...POINT_BY_KIND.values()];
  const lines = [["Floor", "Room", ...kinds.map((k) => k.label)].map(cell).join(",")];
  for (const floor of floors) {
    const report = wiringReport(floor, true);
    for (const row of report.rows) lines.push([floor.name, row.roomName, ...kinds.map((k) => row.counts[k.kind] ?? 0)].map(cell).join(","));
    lines.push([floor.name, "Total", ...kinds.map((k) => report.totals[k.kind] ?? 0)].map(cell).join(","));
  }
  const schedule = dbSchedule(floors);
  if (schedule.rows.length) lines.push("", "DB schedule (indicative)", dbScheduleCsv(schedule));
  return lines.join("\n");
}
