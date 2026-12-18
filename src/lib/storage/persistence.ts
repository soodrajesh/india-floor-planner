import { PX_PER_FT, ROOM_TYPES } from "@/lib/constants";
import { newId } from "@/lib/id";
import { createDefaultProject } from "@/lib/plans/templates";
import {
  DEFAULT_LAYERS,
  DEFAULT_ROOF,
  MAX_ROOF_PITCH,
  MIN_ROOF_PITCH,
  PROJECT_SCHEMA_VERSION,
  type RoofMaterial,
  type RoomSide,
  type RoofSettings,
  type FloorPlan,
  type Layers,
  type FurniturePiece,
  type MeasureLine,
  type Opening,
  type Project,
  type Room,
  type RoomType,
  type UnitSystem,
  type Wall,
} from "@/lib/types";

// The app was renamed from GharSketch to HomeSketch. These keys keep the old name on purpose: changing them would
// hide every plan users have already saved in their browsers.
const STORAGE_KEY = "gharsketch-india-projects";
const ACTIVE_KEY = "gharsketch-india-active";
/** Plans kept in the browser. The oldest are dropped when a new one is saved. */
const MAX_STORED_PROJECTS = 10;
/** Import guard: a plan this large is almost certainly not one of ours. */
export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
const MAX_ITEMS_PER_FLOOR = 5000;
const MAX_FLOORS = 50;

export class ProjectFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProjectFormatError";
  }
}

/** Previous catalog footprints that drew longer than a 12′ room. */
const VEHICLE_FIX: Record<string, { old: [number, number]; next: [number, number] }> = {
  car: { old: [6, 15], next: [5.5, 11.5] },
  suv: { old: [6.5, 16], next: [6, 13] },
};

function nearFt(px: number, ft: number) {
  return Math.abs(px / PX_PER_FT - ft) < 0.25;
}

function fitVehicle(piece: FurniturePiece): FurniturePiece {
  const fix = VEHICLE_FIX[piece.catalogId];
  if (!fix) return piece;
  const upright = nearFt(piece.width, fix.old[0]) && nearFt(piece.height, fix.old[1]);
  const turned = nearFt(piece.width, fix.old[1]) && nearFt(piece.height, fix.old[0]);
  if (!upright && !turned) return piece;
  const width = (turned ? fix.next[1] : fix.next[0]) * PX_PER_FT;
  const height = (turned ? fix.next[0] : fix.next[1]) * PX_PER_FT;
  return {
    ...piece,
    x: piece.x + (piece.width - width) / 2,
    y: piece.y + (piece.height - height) / 2,
    width,
    height,
  };
}

// ---- sanitizing untrusted input (localStorage may be stale or edited; imports come from disk) ----

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function num(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function size(value: unknown, fallback: number): number {
  const n = num(value, fallback);
  return n > 0 ? n : fallback;
}

function str(value: unknown, fallback: string, max = 120): string {
  return typeof value === "string" && value.trim() ? value.slice(0, max) : fallback;
}

function optStr(value: unknown, max = 120): string | undefined {
  return typeof value === "string" && value ? value.slice(0, max) : undefined;
}

function optBool(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

/** Hex colours only. The fill is handed to canvas and CSS, so reject anything else. */
function color(value: unknown): string | undefined {
  return typeof value === "string" && /^#[0-9a-f]{3,8}$/i.test(value) ? value : undefined;
}

function list(value: unknown): Json[] {
  return Array.isArray(value) ? value.slice(0, MAX_ITEMS_PER_FLOOR).filter(isObject) : [];
}

function uniqueId(value: unknown, seen: Set<string>): string {
  let id = typeof value === "string" && value && value.length <= 80 ? value : newId();
  if (seen.has(id)) id = newId();
  seen.add(id);
  return id;
}

const SIDES: readonly RoomSide[] = ["top", "right", "bottom", "left"];
function sides(v: unknown): RoomSide[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out = SIDES.filter((s) => v.includes(s));
  return out.length ? out : undefined;
}

function sanitizeRoom(raw: Json, seen: Set<string>): Room {
  const type: RoomType = ROOM_TYPES.has(raw.type as RoomType) ? (raw.type as RoomType) : "other";
  return {
    id: uniqueId(raw.id, seen),
    type,
    name: str(raw.name, "Room"),
    x: num(raw.x, 0),
    y: num(raw.y, 0),
    width: size(raw.width, PX_PER_FT * 10),
    height: size(raw.height, PX_PER_FT * 10),
    rotation: num(raw.rotation, 0),
    fill: color(raw.fill),
    flipX: optBool(raw.flipX),
    flipY: optBool(raw.flipY),
    locked: optBool(raw.locked),
    openSides: sides(raw.openSides),
  };
}

function sanitizeWall(raw: Json, seen: Set<string>): Wall {
  return {
    id: uniqueId(raw.id, seen),
    x1: num(raw.x1, 0),
    y1: num(raw.y1, 0),
    x2: num(raw.x2, 0),
    y2: num(raw.y2, 0),
    thickness: size(raw.thickness, 12),
    locked: optBool(raw.locked),
  };
}

function sanitizeOpening(raw: Json, seen: Set<string>): Opening {
  const type = raw.type === "window" ? "window" : "door";
  return {
    id: uniqueId(raw.id, seen),
    catalogId: optStr(raw.catalogId),
    type,
    style: optStr(raw.style) ?? (type === "door" ? "single" : "standard"),
    label: optStr(raw.label) ?? (type === "door" ? "Door" : "Window"),
    x: num(raw.x, 0),
    y: num(raw.y, 0),
    width: size(raw.width, PX_PER_FT * 3),
    rotation: num(raw.rotation, 0),
    flipX: optBool(raw.flipX),
    flipY: optBool(raw.flipY),
    locked: optBool(raw.locked),
  };
}

function sanitizeFurniture(raw: Json, seen: Set<string>): FurniturePiece {
  return fitVehicle({
    id: uniqueId(raw.id, seen),
    catalogId: str(raw.catalogId, "unknown", 80),
    name: str(raw.name, "Item"),
    x: num(raw.x, 0),
    y: num(raw.y, 0),
    width: size(raw.width, PX_PER_FT * 2),
    height: size(raw.height, PX_PER_FT * 2),
    rotation: num(raw.rotation, 0),
    fill: color(raw.fill),
    flipX: optBool(raw.flipX),
    flipY: optBool(raw.flipY),
    locked: optBool(raw.locked),
  });
}

function sanitizeMeasure(raw: Json, seen: Set<string>): MeasureLine {
  return {
    id: uniqueId(raw.id, seen),
    x1: num(raw.x1, 0),
    y1: num(raw.y1, 0),
    x2: num(raw.x2, 0),
    y2: num(raw.y2, 0),
  };
}

function sanitizeLayers(raw: unknown): Layers {
  const src = isObject(raw) ? raw : {};
  return {
    furniture: bool(src.furniture, DEFAULT_LAYERS.furniture),
    openings: bool(src.openings, DEFAULT_LAYERS.openings),
    measures: bool(src.measures, DEFAULT_LAYERS.measures),
    dimensions: bool(src.dimensions, DEFAULT_LAYERS.dimensions),
    wiring: bool(src.wiring, DEFAULT_LAYERS.wiring),
    structure: bool(src.structure, DEFAULT_LAYERS.structure),
    below: bool(src.below, DEFAULT_LAYERS.below),
  };
}

function sanitizeRoof(raw: unknown): RoofSettings {
  const src = isObject(raw) ? raw : {};
  const material: RoofMaterial = src.material === "slate" ? "slate" : "tin";
  const picked = color(src.color);
  // Older plans kept one colour for whichever material was chosen.
  const legacySlate = material === "slate" && src.slateColor === undefined;
  const pick = <T extends string>(v: unknown, ok: readonly T[]): Record<string, T> =>
    isObject(v) ? Object.fromEntries(Object.entries(v).filter(([k, x]) => k.length > 0 && k.length < 80 && ok.includes(x as T)).map(([k, x]) => [k, x as T])) : {};
  return {
    style: src.style === "pitched" ? "pitched" : "flat",
    material,
    materials: pick(src.materials, ["tin", "slate"] as const),
    color: legacySlate ? DEFAULT_ROOF.color : (picked ?? DEFAULT_ROOF.color),
    slateColor: (legacySlate ? picked : color(src.slateColor)) ?? DEFAULT_ROOF.slateColor,
    pitch: Math.min(MAX_ROOF_PITCH, Math.max(MIN_ROOF_PITCH, num(src.pitch, DEFAULT_ROOF.pitch))),
    floors: pick(src.floors, ["flat", "pitched"] as const),
  };
}

function sanitizeFloor(raw: Json, index: number): FloorPlan {
  const seen = new Set<string>();
  return {
    id: uniqueId(raw.id, new Set()),
    name: str(raw.name, index === 0 ? "Ground Floor" : `Floor ${index + 1}`),
    level: Math.trunc(num(raw.level, index)),
    rooms: list(raw.rooms).map((r) => sanitizeRoom(r, seen)),
    walls: list(raw.walls).map((r) => sanitizeWall(r, seen)),
    openings: list(raw.openings).map((r) => sanitizeOpening(r, seen)),
    furniture: list(raw.furniture).map((r) => sanitizeFurniture(r, seen)),
    measures: list(raw.measures).map((r) => sanitizeMeasure(r, seen)),
  };
}

/** Validate and normalise untrusted data into a Project. Throws ProjectFormatError when it is not a plan. */
export function sanitizeProject(raw: unknown): Project {
  if (!isObject(raw)) throw new ProjectFormatError("Not a HomeSketch plan");
  if (!Array.isArray(raw.floors) || raw.floors.length === 0) throw new ProjectFormatError("Plan has no floors");
  if (typeof raw.schemaVersion === "number" && raw.schemaVersion > PROJECT_SCHEMA_VERSION) {
    throw new ProjectFormatError("Plan was saved by a newer version of HomeSketch");
  }
  const floors = raw.floors
    .slice(0, MAX_FLOORS)
    .filter(isObject)
    .map((floor, index) => sanitizeFloor(floor, index));
  if (floors.length === 0) throw new ProjectFormatError("Plan has no valid floors");
  const floorIds = new Set<string>();
  for (const floor of floors) {
    if (floorIds.has(floor.id)) floor.id = newId();
    floorIds.add(floor.id);
  }
  const activeFloorId =
    typeof raw.activeFloorId === "string" && floorIds.has(raw.activeFloorId) ? raw.activeFloorId : floors[0].id;
  const unit: UnitSystem = raw.unit === "m" ? "m" : "ft";
  const updatedAt =
    typeof raw.updatedAt === "string" && !Number.isNaN(Date.parse(raw.updatedAt))
      ? raw.updatedAt
      : new Date().toISOString();
  return {
    id: uniqueId(raw.id, new Set()),
    schemaVersion: PROJECT_SCHEMA_VERSION,
    name: str(raw.name, "My Home Plan", 80),
    unit,
    northAngle: num(raw.northAngle, 0),
    showVastu: bool(raw.showVastu, false),
    showGrid: bool(raw.showGrid, true),
    snapToGrid: bool(raw.snapToGrid, true),
    snapToObjects: bool(raw.snapToObjects, true),
    layers: sanitizeLayers(raw.layers),
    roof: sanitizeRoof(raw.roof),
    floors,
    activeFloorId,
    updatedAt,
  };
}

// ---- browser storage ----

function readMap(): Record<string, unknown> {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return {};
  const parsed: unknown = JSON.parse(raw);
  return isObject(parsed) ? parsed : {};
}

/** Last saved plan, or a blank one when storage is empty, blocked, or corrupt. */
export function loadProject(): Project {
  if (typeof window === "undefined") return createDefaultProject();
  try {
    const map = readMap();
    const activeId = localStorage.getItem(ACTIVE_KEY);
    const candidates = [activeId ? map[activeId] : undefined, ...Object.values(map)];
    for (const candidate of candidates) {
      if (candidate === undefined) continue;
      try {
        return sanitizeProject(candidate);
      } catch {
        // try the next stored plan
      }
    }
  } catch {
    // storage blocked or unparsable: start fresh
  }
  return createDefaultProject();
}

export type SaveResult = { ok: true } | { ok: false; reason: string };

export function saveProject(project: Project): SaveResult {
  if (typeof window === "undefined") return { ok: true };
  try {
    let map: Record<string, unknown>;
    try {
      map = readMap();
    } catch {
      map = {};
    }
    map[project.id] = { ...project, updatedAt: new Date().toISOString() };
    const entries = Object.entries(map);
    if (entries.length > MAX_STORED_PROJECTS) {
      const stamp = (value: unknown) => (isObject(value) && typeof value.updatedAt === "string" ? value.updatedAt : "");
      entries.sort(([, a], [, b]) => stamp(b).localeCompare(stamp(a)));
      map = Object.fromEntries(entries.slice(0, MAX_STORED_PROJECTS));
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    localStorage.setItem(ACTIVE_KEY, project.id);
    return { ok: true };
  } catch (error) {
    const quota = error instanceof DOMException && error.name === "QuotaExceededError";
    return {
      ok: false,
      reason: quota ? "Browser storage is full. Export your plan to keep it." : "Browser storage is unavailable. Export your plan to keep it.",
    };
  }
}

export function clearStoredProjects(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(ACTIVE_KEY);
  } catch {
    // nothing to clear
  }
}

export function exportProjectJson(project: Project): string {
  return JSON.stringify(project, null, 2);
}

/** Parse a plan file. Always returns a fresh project id so an import never overwrites a stored plan. */
export function importProjectJson(json: string): Project {
  if (json.length > MAX_IMPORT_BYTES) throw new ProjectFormatError("File is too large");
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new ProjectFormatError("File is not valid JSON");
  }
  const project = sanitizeProject(parsed);
  return { ...project, id: newId(), updatedAt: new Date().toISOString() };
}

export interface StoredPlanSummary {
  id: string;
  name: string;
  updatedAt: string;
  floors: number;
  rooms: number;
  active: boolean;
}

/** Every plan kept in this browser, newest first. Unreadable entries are skipped. */
export function listStoredProjects(): StoredPlanSummary[] {
  if (typeof window === "undefined") return [];
  try {
    const activeId = localStorage.getItem(ACTIVE_KEY);
    const out: StoredPlanSummary[] = [];
    for (const raw of Object.values(readMap())) {
      try {
        const p = sanitizeProject(raw);
        out.push({
          id: p.id,
          name: p.name,
          updatedAt: p.updatedAt,
          floors: p.floors.length,
          rooms: p.floors.reduce((n, f) => n + f.rooms.length, 0),
          active: p.id === activeId,
        });
      } catch {
        // skip damaged entry
      }
    }
    return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

export function loadStoredProject(id: string): Project | null {
  try {
    const raw = readMap()[id];
    return raw === undefined ? null : sanitizeProject(raw);
  } catch {
    return null;
  }
}

export function deleteStoredProject(id: string): void {
  try {
    const map = readMap();
    delete map[id];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // nothing to delete
  }
}
