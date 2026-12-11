import { newId } from "@/lib/id";
import type {
  FloorPlan,
  FurniturePiece,
  MeasureLine,
  Opening,
  Room,
  Selection,
  SelectableKind,
  Wall,
} from "@/lib/types";

/** Pure operations on a floor for a set of selected items. The store only wires them to state. */

function idsOf(items: Selection[], kind: SelectableKind): Set<string> {
  return new Set(items.filter((item) => item.kind === kind).map((item) => item.id));
}

export function translateItems(floor: FloorPlan, items: Selection[], dx: number, dy: number): FloorPlan {
  const rooms = idsOf(items, "room");
  const furniture = idsOf(items, "furniture");
  const openings = idsOf(items, "opening");
  const walls = idsOf(items, "wall");
  const measures = idsOf(items, "measure");
  const shift = <T extends { x: number; y: number }>(item: T): T => ({ ...item, x: item.x + dx, y: item.y + dy });
  const shiftLine = <T extends { x1: number; y1: number; x2: number; y2: number }>(item: T): T => ({
    ...item,
    x1: item.x1 + dx,
    y1: item.y1 + dy,
    x2: item.x2 + dx,
    y2: item.y2 + dy,
  });
  return {
    ...floor,
    rooms: floor.rooms.map((item) => (rooms.has(item.id) ? shift(item) : item)),
    furniture: floor.furniture.map((item) => (furniture.has(item.id) ? shift(item) : item)),
    openings: floor.openings.map((item) => (openings.has(item.id) ? shift(item) : item)),
    walls: floor.walls.map((item) => (walls.has(item.id) ? shiftLine(item) : item)),
    measures: floor.measures.map((item) => (measures.has(item.id) ? shiftLine(item) : item)),
  };
}

export function removeItems(floor: FloorPlan, items: Selection[]): FloorPlan {
  const rooms = idsOf(items, "room");
  const furniture = idsOf(items, "furniture");
  const openings = idsOf(items, "opening");
  const walls = idsOf(items, "wall");
  const measures = idsOf(items, "measure");
  return {
    ...floor,
    rooms: floor.rooms.filter((item) => !rooms.has(item.id)),
    furniture: floor.furniture.filter((item) => !furniture.has(item.id)),
    openings: floor.openings.filter((item) => !openings.has(item.id)),
    walls: floor.walls.filter((item) => !walls.has(item.id)),
    measures: floor.measures.filter((item) => !measures.has(item.id)),
  };
}

export type ClipboardEntry =
  | { kind: "room"; item: Room }
  | { kind: "wall"; item: Wall }
  | { kind: "opening"; item: Opening }
  | { kind: "furniture"; item: FurniturePiece }
  | { kind: "measure"; item: MeasureLine };

export function collectItems(floor: FloorPlan, items: Selection[]): ClipboardEntry[] {
  const out: ClipboardEntry[] = [];
  for (const picked of items) {
    switch (picked.kind) {
      case "room": {
        const item = floor.rooms.find((r) => r.id === picked.id);
        if (item) out.push({ kind: "room", item: structuredClone(item) });
        break;
      }
      case "furniture": {
        const item = floor.furniture.find((r) => r.id === picked.id);
        if (item) out.push({ kind: "furniture", item: structuredClone(item) });
        break;
      }
      case "opening": {
        const item = floor.openings.find((r) => r.id === picked.id);
        if (item) out.push({ kind: "opening", item: structuredClone(item) });
        break;
      }
      case "wall": {
        const item = floor.walls.find((r) => r.id === picked.id);
        if (item) out.push({ kind: "wall", item: structuredClone(item) });
        break;
      }
      case "measure": {
        const item = floor.measures.find((r) => r.id === picked.id);
        if (item) out.push({ kind: "measure", item: structuredClone(item) });
        break;
      }
    }
  }
  return out;
}

/** The clipboard as a throwaway floor, so geometry helpers can measure it. */
export function entriesToFloor(entries: ClipboardEntry[]): FloorPlan {
  const pick = <T>(kind: ClipboardEntry["kind"]) => entries.filter((e) => e.kind === kind).map((e) => e.item as T);
  return {
    id: "clipboard",
    name: "clipboard",
    level: 0,
    rooms: pick<Room>("room"),
    walls: pick<Wall>("wall"),
    openings: pick<Opening>("opening"),
    furniture: pick<FurniturePiece>("furniture"),
    measures: pick<MeasureLine>("measure"),
  };
}

/** Append copies of `entries`, moved by (dx, dy) px. Returns the new floor and the new selection. */
export function pasteItems(
  floor: FloorPlan,
  entries: ClipboardEntry[],
  dx: number,
  dy: number,
): { floor: FloorPlan; selection: Selection[] } {
  let next = floor;
  const selection: Selection[] = [];
  for (const entry of entries) {
    const id = newId();
    selection.push({ kind: entry.kind, id });
    switch (entry.kind) {
      case "room":
        next = {
          ...next,
          rooms: [...next.rooms, { ...entry.item, id, x: entry.item.x + dx, y: entry.item.y + dy, name: `${entry.item.name} copy` }],
        };
        break;
      case "furniture":
        next = { ...next, furniture: [...next.furniture, { ...entry.item, id, x: entry.item.x + dx, y: entry.item.y + dy }] };
        break;
      case "opening":
        next = { ...next, openings: [...next.openings, { ...entry.item, id, x: entry.item.x + dx, y: entry.item.y + dy }] };
        break;
      case "wall":
        next = {
          ...next,
          walls: [
            ...next.walls,
            { ...entry.item, id, x1: entry.item.x1 + dx, y1: entry.item.y1 + dy, x2: entry.item.x2 + dx, y2: entry.item.y2 + dy },
          ],
        };
        break;
      case "measure":
        next = {
          ...next,
          measures: [
            ...next.measures,
            { ...entry.item, id, x1: entry.item.x1 + dx, y1: entry.item.y1 + dy, x2: entry.item.x2 + dx, y2: entry.item.y2 + dy },
          ],
        };
        break;
    }
  }
  return { floor: next, selection };
}

/** Move one item to the front (end of its list) or back (start of its list). */
export function reorderItem(floor: FloorPlan, item: Selection, where: "front" | "back"): FloorPlan {
  const move = <T extends { id: string }>(list: T[]) => {
    const index = list.findIndex((entry) => entry.id === item.id);
    if (index < 0) return list;
    const next = list.slice();
    const [picked] = next.splice(index, 1);
    if (where === "front") next.push(picked);
    else next.unshift(picked);
    return next;
  };
  switch (item.kind) {
    case "room":
      return { ...floor, rooms: move(floor.rooms) };
    case "furniture":
      return { ...floor, furniture: move(floor.furniture) };
    case "opening":
      return { ...floor, openings: move(floor.openings) };
    case "wall":
      return { ...floor, walls: move(floor.walls) };
    case "measure":
      return { ...floor, measures: move(floor.measures) };
  }
}
