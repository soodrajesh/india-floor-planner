import { floorPoints } from "./inventory";
import { POINT_BY_KIND, type CircuitGroup, type PointKind } from "./points";
import type { FloorPlan, RoomType } from "@/lib/types";

/**
 * Indicative breaker and wire sizes for each kind of circuit, from common Indian residential guides.
 * They are not a design: the electrician sizes cable and breakers from the real loads, run lengths and the DISCOM's rules.
 */
interface Spec {
  title: string;
  breaker: string;
  wire: string;
  /** Most points on one circuit; null means one point per circuit. */
  cap: number | null;
}

export const CIRCUIT_SPECS: Record<Exclude<CircuitGroup, "none">, Spec> = {
  lighting: { title: "Lights and fans", breaker: "6 A MCB", wire: "1.5 mm² copper", cap: 10 },
  socket: { title: "Sockets and low-power points", breaker: "16 A RCBO", wire: "2.5 mm² copper", cap: 8 },
  kitchen: { title: "Kitchen and utility power", breaker: "20 A RCBO", wire: "4 mm² copper", cap: 6 },
  ac: { title: "AC", breaker: "20 to 32 A MCB by tonnage", wire: "4 mm² copper", cap: null },
  geyser: { title: "Geyser", breaker: "16 to 25 A MCB", wire: "4 mm² copper", cap: null },
  induction: { title: "Induction hob", breaker: "25 A MCB", wire: "4 to 6 mm² copper", cap: null },
  washing: { title: "Washing machine", breaker: "16 A RCBO", wire: "2.5 mm² copper", cap: null },
  ev: { title: "EV charger", breaker: "per charger sheet (32 to 40 A), Type A 30 mA RCBO", wire: "6 mm² copper, confirm", cap: null },
  pump: { title: "Water pump", breaker: "per motor rating (10 to 16 A)", wire: "2.5 mm² copper", cap: null },
  inverter: { title: "Inverter / UPS input", breaker: "per inverter rating (16 A typical)", wire: "2.5 mm² copper", cap: null },
};

/**
 * Rough watts for the dedicated heavy loads only. Lights, fans and sockets are left out on purpose: how much of
 * them runs at once is a judgement (diversity), and a plain sum would badly overstate the demand.
 */
export const HEAVY_WATTS: Partial<Record<PointKind, number>> = { ac: 1800, geyser: 2000, induction: 2000, washing: 1000, ev: 7200, pump: 750 };

const KITCHEN_ROOMS: RoomType[] = ["kitchen", "utility"];

export interface CircuitRow {
  id: string;
  floor: string;
  group: Exclude<CircuitGroup, "none">;
  name: string;
  rooms: string[];
  points: number;
  breaker: string;
  wire: string;
  /** Piece ids on this circuit, for per-point lookup. */
  pieceIds: string[];
}

export interface DbSchedule {
  rows: CircuitRow[];
  /** Circuit ways needed, and the smallest standard DB that leaves spare ways (null: needs a main DB plus sub-DBs). */
  ways: number;
  recommendedWays: number | null;
  /** Dedicated heavy loads (AC, geyser, hob, washer, EV, pump) if every one ran at once. */
  heavyKw: number;
  notes: string[];
  /** Piece id to circuit id. */
  assignment: Map<string, string>;
}

const DB_SIZES = [4, 6, 8, 12, 16, 24];
/** Spare ways left for later: at least 2, or about 15%. */
const spare = (ways: number) => Math.max(2, Math.ceil(ways * 0.15));
const PREFIX: Record<Exclude<CircuitGroup, "none">, string> = { lighting: "L", socket: "S", kitchen: "K", ac: "AC", geyser: "G", induction: "H", washing: "W", ev: "EV", pump: "P", inverter: "I" };

/** Which circuit group a point goes on. Heavy 16 A sockets in the kitchen or utility join the kitchen circuit. */
function groupOf(kind: PointKind, roomType: RoomType | null): Exclude<CircuitGroup, "none"> | null {
  const group = POINT_BY_KIND.get(kind)?.circuit ?? "none";
  if (group === "none") return null;
  if (group === "socket" && (kind === "socket-16a" || kind === "socket-6a") && roomType && KITCHEN_ROOMS.includes(roomType)) return "kitchen";
  return group;
}

/**
 * Split every point on every floor into circuits and number them. Lights and sockets are kept apart so a socket fault
 * never darkens the house, grouped room by room so a circuit stays in one part of the home, and capped per circuit.
 * AC, geyser, hob, washer, EV, pump and inverter each get their own way.
 */
export function dbSchedule(floors: FloorPlan[]): DbSchedule {
  const rows: CircuitRow[] = [];
  const assignment = new Map<string, string>();
  const counters: Partial<Record<string, number>> = {};
  const nextId = (group: Exclude<CircuitGroup, "none">) => {
    counters[group] = (counters[group] ?? 0) + 1;
    return `${PREFIX[group]}${counters[group]}`;
  };
  let watts = 0;

  for (const floor of floors) {
    const points = floorPoints(floor);
    const roomById = new Map(floor.rooms.map((r) => [r.id, r]));
    // Plan order: rooms as drawn, so neighbours tend to share a circuit.
    const order = (id: string | null) => (id ? floor.rooms.findIndex((r) => r.id === id) : floor.rooms.length);
    const sorted = [...points].sort((a, b) => order(a.roomId) - order(b.roomId));
    const shared = new Map<Exclude<CircuitGroup, "none">, Array<{ id: string; kind: PointKind; room: string }>>();

    for (const p of sorted) {
      watts += HEAVY_WATTS[p.kind] ?? 0;
      const room = p.roomId ? roomById.get(p.roomId) : undefined;
      const group = groupOf(p.kind, room?.type ?? null);
      if (!group) continue;
      const spec = CIRCUIT_SPECS[group];
      if (spec.cap === null) {
        const id = nextId(group);
        rows.push({ id, floor: floor.name, group, name: `${spec.title}${room ? `: ${room.name}` : ""}`, rooms: room ? [room.name] : [], points: 1, breaker: spec.breaker, wire: spec.wire, pieceIds: [p.piece.id] });
        assignment.set(p.piece.id, id);
      } else {
        const list = shared.get(group) ?? [];
        list.push({ id: p.piece.id, kind: p.kind, room: room?.name ?? "Outside rooms" });
        shared.set(group, list);
      }
    }

    for (const [group, list] of shared) {
      const spec = CIRCUIT_SPECS[group];
      // Fill a circuit room by room; start a new one rather than split a room across circuits unless the room alone exceeds the cap.
      let current: typeof list = [];
      const flush = () => {
        if (!current.length) return;
        const id = nextId(group);
        const rooms = [...new Set(current.map((c) => c.room))];
        rows.push({ id, floor: floor.name, group, name: `${spec.title}: ${rooms.length > 3 ? `${rooms.slice(0, 3).join(", ")} +${rooms.length - 3}` : rooms.join(", ")}`, rooms, points: current.length, breaker: spec.breaker, wire: spec.wire, pieceIds: current.map((c) => c.id) });
        for (const c of current) assignment.set(c.id, id);
        current = [];
      };
      const byRoom = new Map<string, typeof list>();
      for (const item of list) byRoom.set(item.room, [...(byRoom.get(item.room) ?? []), item]);
      for (const items of byRoom.values()) {
        if (current.length && current.length + items.length > spec.cap!) flush();
        for (const item of items) {
          current.push(item);
          if (current.length >= spec.cap!) flush();
        }
      }
      flush();
    }
  }

  const ways = rows.length;
  const recommendedWays = ways === 0 ? null : (DB_SIZES.find((size) => size >= ways + spare(ways)) ?? null);
  const notes: string[] = [];
  if (ways) {
    notes.push("Fit a 30 mA RCCB at the incomer, as IS 732:2019 asks for domestic installations (check its exemptions), and RCBOs on wet-area, kitchen and EV circuits.");
    notes.push("Earth every socket and metal body. Use copper, FRLS wire.");
    if (floors.length > 1) notes.push("With more than one floor, a small sub-DB on each upper floor keeps cable runs short.");
    if (recommendedWays === null) notes.push("This is more ways than one standard DB holds with spare: use a main DB plus a sub-DB per floor or zone.");
    notes.push("Breaker and wire sizes are typical figures from common guides. The electrician sets them from real loads, cable length and DISCOM rules.");
  }
  return { rows, ways, recommendedWays, heavyKw: Math.round(watts / 100) / 10, notes, assignment };
}

export function dbScheduleCsv(schedule: DbSchedule): string {
  const cell = (v: string | number) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  return [["Way", "Floor", "Circuit", "Rooms", "Points", "Breaker", "Wire"].map(cell).join(","), ...schedule.rows.map((r) => [r.id, r.floor, r.name, r.rooms.join("; "), r.points, r.breaker, r.wire].map(cell).join(","))].join("\n");
}
