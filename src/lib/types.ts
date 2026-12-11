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
  | "parking"
  | "staircase"
  | "terrace"
  | "dress"
  | "other";

export type SelectableKind = "room" | "wall" | "opening" | "furniture" | "measure";

export interface Selection {
  kind: SelectableKind;
  id: string;
}

export interface Room {
  id: string;
  /** Locked items can't be moved, resized, rotated or deleted until unlocked. */
  locked?: boolean;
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
  /** Locked items can't be moved, resized, rotated or deleted until unlocked. */
  locked?: boolean;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness: number;
}

export interface Opening {
  id: string;
  /** Locked items can't be moved, resized, rotated or deleted until unlocked. */
  locked?: boolean;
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
  /** Locked items can't be moved, resized, rotated or deleted until unlocked. */
  locked?: boolean;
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

/** Which kinds of drawing are visible. Hidden layers still exist and still export to JSON. */
export interface Layers {
  furniture: boolean;
  openings: boolean;
  measures: boolean;
  dimensions: boolean;
}

export const DEFAULT_LAYERS: Layers = { furniture: true, openings: true, measures: true, dimensions: true };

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
  layers: Layers;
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