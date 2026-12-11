import type { FurniturePiece, Project } from "./types";
import { createDefaultProject } from "./templates";
import { PX_PER_FT } from "./constants";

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

const STORAGE_KEY = "gharsketch-india-projects";
const ACTIVE_KEY = "gharsketch-india-active";

function normalizeProject(project: Project): Project {
  return {
    ...project,
    snapToObjects: project.snapToObjects ?? true,
    floors: project.floors.map((f) => ({
      ...f,
      openings: f.openings.map((o) => ({
        ...o,
        style: o.style ?? (o.type === "door" ? "single" : "standard"),
        label: o.label ?? (o.type === "door" ? "Door" : "Window"),
      })),
      furniture: f.furniture.map(fitVehicle),
    })),
  };
}

export function loadProject(): Project {
  if (typeof window === "undefined") return createDefaultProject();
  try {
    const activeId = localStorage.getItem(ACTIVE_KEY);
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultProject();
    const map = JSON.parse(raw) as Record<string, Project>;
    if (activeId && map[activeId]) return normalizeProject(map[activeId]);
    const first = Object.values(map)[0];
    return first ? normalizeProject(first) : createDefaultProject();
  } catch {
    return createDefaultProject();
  }
}

export function saveProject(project: Project): void {
  if (typeof window === "undefined") return;
  const raw = localStorage.getItem(STORAGE_KEY);
  const map = raw ? (JSON.parse(raw) as Record<string, Project>) : {};
  map[project.id] = { ...project, updatedAt: new Date().toISOString() };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  localStorage.setItem(ACTIVE_KEY, project.id);
}

export function exportProjectJson(project: Project): string {
  return JSON.stringify(project, null, 2);
}

export function importProjectJson(json: string): Project {
  const parsed = JSON.parse(json) as Project;
  if (!parsed.floors?.length) throw new Error("Invalid project file");
  return normalizeProject({
    ...parsed,
    id: crypto.randomUUID(),
    updatedAt: new Date().toISOString(),
  });
}