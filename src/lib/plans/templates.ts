import { PX_PER_FT } from "@/lib/constants";
import { newId } from "@/lib/id";
import { furnishFloor, type FtRoom } from "./layoutEngine";
import { TEMPLATE_DEFS, type FloorDef, type TemplateDef } from "./templateData";
import { DEFAULT_LAYERS, DEFAULT_ROOF, PROJECT_SCHEMA_VERSION, type FloorPlan, type Project, type Room } from "@/lib/types";

export interface LayoutTemplate extends Omit<TemplateDef, "floors"> {
  floors: Array<{ name: string; rooms: Room[] }>;
  /** Total room area across floors, in sq ft. */
  totalSqFt: number;
  bedrooms: number;
}

const toRoom = ([type, name, x, y, w, h]: FloorDef["rooms"][number]): Room => ({
  id: newId(),
  type,
  name,
  x: x * PX_PER_FT,
  y: y * PX_PER_FT,
  width: w * PX_PER_FT,
  height: h * PX_PER_FT,
  rotation: 0,
});

const sqFt = (rooms: Room[]) => rooms.reduce((sum, r) => sum + (r.width / PX_PER_FT) * (r.height / PX_PER_FT), 0);

function describe(def: TemplateDef): LayoutTemplate {
  const floors = def.floors.map((f) => ({ name: f.name, rooms: f.rooms.map(toRoom) }));
  const all = floors.flatMap((f) => f.rooms);
  return {
    ...def,
    floors,
    totalSqFt: sqFt(all),
    bedrooms: all.filter((r) => r.type === "bedroom" || r.type === "master-bedroom").length,
  };
}

/** Starter plans for typical Indian homes. Built once for the gallery; applying one makes fresh ids. */
export const INDIAN_TEMPLATES: LayoutTemplate[] = TEMPLATE_DEFS.map(describe);

export function getTemplate(id: string): LayoutTemplate | undefined {
  return INDIAN_TEMPLATES.find((t) => t.id === id);
}

/** Rooms with doors, windows and furniture for one floor of a template. */
export function buildTemplateFloor(def: FloorDef, base: FloorPlan, top: boolean): FloorPlan {
  const rooms = def.rooms.map(toRoom);
  const ft: FtRoom[] = rooms.map((r) => ({
    id: r.id,
    type: r.type,
    name: r.name,
    x: r.x / PX_PER_FT,
    y: r.y / PX_PER_FT,
    w: r.width / PX_PER_FT,
    h: r.height / PX_PER_FT,
  }));
  const { openings, furniture } = furnishFloor(ft, { top });
  return { ...base, rooms, walls: [], openings, furniture, measures: [] };
}

/** Put a template's first floor on `floor`, keeping the floor's identity. */
export function applyTemplateToFloor(floor: FloorPlan, templateId: string): FloorPlan {
  const def = TEMPLATE_DEFS.find((t) => t.id === templateId);
  if (!def) return floor;
  return buildTemplateFloor(def.floors[0], floor, def.floors.length === 1);
}

/**
 * Apply a template to a project. A flat fills the active floor. A house replaces every floor with the template's
 * floors, since a house is a whole building.
 */
export function applyTemplateToProject(project: Project, templateId: string): Project {
  const def = TEMPLATE_DEFS.find((t) => t.id === templateId);
  if (!def) return project;
  if (def.category === "flat") {
    return {
      ...project,
      floors: project.floors.map((f) => (f.id === project.activeFloorId ? buildTemplateFloor(def.floors[0], f, true) : f)),
    };
  }
  const floors = def.floors.map((fd, level) =>
    buildTemplateFloor(fd, { id: newId(), name: fd.name, level, rooms: [], walls: [], openings: [], furniture: [], measures: [] }, level === def.floors.length - 1),
  );
  return { ...project, floors, activeFloorId: floors[0].id };
}

export function createDefaultProject(): Project {
  const floorId = newId();
  return {
    id: newId(),
    schemaVersion: PROJECT_SCHEMA_VERSION,
    name: "My Home Plan",
    unit: "ft",
    northAngle: 0,
    showVastu: false,
    showGrid: true,
    snapToGrid: true,
    snapToObjects: true,
    layers: { ...DEFAULT_LAYERS },
    roof: { ...DEFAULT_ROOF },
    activeFloorId: floorId,
    updatedAt: new Date().toISOString(),
    floors: [
      {
        id: floorId,
        name: "Ground Floor",
        level: 0,
        rooms: [],
        walls: [],
        openings: [],
        furniture: [],
        measures: [],
      },
    ],
  };
}