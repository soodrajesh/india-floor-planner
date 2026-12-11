import { PX_PER_FT, ROOM_PRESETS } from "@/lib/constants";
import { newId } from "@/lib/id";
import { allItems, selectionBounds } from "@/lib/geometry/transform";
import { snapPx } from "@/lib/units";
import type { HistoryEntry } from "./state";
import type { FloorPlan, FurniturePiece, Opening, Project, Room, RoomType, Selection, Tool, Wall } from "@/lib/types";

export const FLOOR_NAMES = ["Ground Floor", "First Floor", "Second Floor", "Third Floor", "Fourth Floor", "Fifth Floor"];

export function floorNameForLevel(level: number): string {
  return FLOOR_NAMES[level] ?? `Floor ${level}`;
}

/** Common pivot so every floor turns about the same point and stays stacked. */
export function planPivot(project: Project): { x: number; y: number } {
  const active = project.floors.find((f) => f.id === project.activeFloorId) ?? project.floors[0];
  const b = selectionBounds(active, allItems(active));
  return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : { x: 0, y: 0 };
}

export function lockedIds(floor: FloorPlan): Set<string> {
  const ids = new Set<string>();
  for (const list of [floor.rooms, floor.walls, floor.openings, floor.furniture]) for (const item of list) if (item.locked) ids.add(item.id);
  return ids;
}

/** The part of a selection that may be changed. Locked items are skipped by every edit. */
export function editable(floor: FloorPlan, selection: Selection[]): Selection[] {
  const locked = lockedIds(floor);
  return locked.size ? selection.filter((item) => !locked.has(item.id)) : selection;
}

export function focusItem(selection: Selection[]): Selection | null {
  return selection.at(-1) ?? null;
}

export function sameItem(a: Selection, b: Selection) {
  return a.kind === b.kind && a.id === b.id;
}

export function withFloor(project: Project, floorId: string, fn: (f: FloorPlan) => FloorPlan): Project {
  return {
    ...project,
    floors: project.floors.map((f) => (f.id === floorId ? fn(f) : f)),
  };
}

export interface Patchers {
  room?: (item: Room) => Partial<Room>;
  furniture?: (item: FurniturePiece) => Partial<FurniturePiece>;
  opening?: (item: Opening) => Partial<Opening>;
  wall?: (item: Wall) => Partial<Wall>;
}

/** Apply a per-kind patch to every selected item in one pass. */
export function patchItems(floor: FloorPlan, items: Selection[], patch: Patchers): FloorPlan {
  const pick = (kind: Selection["kind"]) => new Set(items.filter((i) => i.kind === kind).map((i) => i.id));
  const rooms = pick("room");
  const furniture = pick("furniture");
  const openings = pick("opening");
  const walls = pick("wall");
  const apply = <T extends { id: string }>(list: T[], ids: Set<string>, fn?: (item: T) => Partial<T>) =>
    fn && ids.size ? list.map((item) => (ids.has(item.id) ? { ...item, ...fn(item) } : item)) : list;
  return {
    ...floor,
    rooms: apply(floor.rooms, rooms, patch.room),
    furniture: apply(floor.furniture, furniture, patch.furniture),
    openings: apply(floor.openings, openings, patch.opening),
    walls: apply(floor.walls, walls, patch.wall),
  };
}

export function defaultRoomAt(type: RoomType, x: number, y: number, snap: boolean): Room {
  const preset = ROOM_PRESETS.find((p) => p.type === type) ?? ROOM_PRESETS[0];
  const w = preset.widthFt * PX_PER_FT;
  const h = preset.heightFt * PX_PER_FT;
  return {
    id: newId(),
    type,
    name: preset.defaultName,
    x: snapPx(x - w / 2, snap),
    y: snapPx(y - h / 2, snap),
    width: w,
    height: h,
    rotation: 0,
  };
}

export const CLEAN_SESSION = {
  selection: [] as Selection[],
  historyPast: [] as HistoryEntry[],
  historyFuture: [] as HistoryEntry[],
  pendingFootprint: null,
  placementCatalogId: null,
  wallDraft: null,
  measureDraft: null,
  tool: "select" as Tool,
};

