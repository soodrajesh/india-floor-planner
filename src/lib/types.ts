export type UnitSystem = "ft" | "m";

export type Tool =
  | "select"
  | "room"
  | "wall"
  | "door"
  | "window"
  | "measure"
  | "pan";

export type RoomType =
  | "living"
  | "bedroom"
  | "master-bedroom"
  | "kitchen"
  | "dining"
  | "bathroom"
  | "toilet"
  | "pooja"
  | "balcony"
  | "utility"
  | "study"
  | "store"
  | "foyer"
  | "other";

export type SelectableKind = "room" | "wall" | "opening" | "furniture" | "measure";

export interface Selection {
  kind: SelectableKind;
  id: string;
}

export interface Room {
  id: string;
  type: RoomType;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  fill?: string;
  flipX?: boolean;
  flipY?: boolean;
}

export interface Wall {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness: number;
}

export interface Opening {
  id: string;
  catalogId?: string;
  type: "door" | "window";
  style?: string;
  label?: string;
  x: number;
  y: number;
  width: number;
  rotation: number;
  flipX?: boolean;
  flipY?: boolean;
}

export interface FurniturePiece {
  id: string;
  catalogId: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  fill?: string;
  flipX?: boolean;
  flipY?: boolean;
}

export interface MeasureLine {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface FloorPlan {
  id: string;
  name: string;
  level: number;
  rooms: Room[];
  walls: Wall[];
  openings: Opening[];
  furniture: FurniturePiece[];
  measures: MeasureLine[];
}

/** Bump when the stored shape changes in a way `sanitizeProject` must migrate. */
export const PROJECT_SCHEMA_VERSION = 1;

export interface Project {
  id: string;
  schemaVersion: number;
  name: string;
  unit: UnitSystem;
  /** Degrees clockwise from screen-up to geographic north */
  northAngle: number;
  showVastu: boolean;
  showGrid: boolean;
  snapToGrid: boolean;
  snapToObjects: boolean;
  floors: FloorPlan[];
  activeFloorId: string;
  updatedAt: string;
}

export interface RoomPreset {
  type: RoomType;
  label: string;
  defaultName: string;
  widthFt: number;
  heightFt: number;
  color: string;
}