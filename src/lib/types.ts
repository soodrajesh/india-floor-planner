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

export type RoomSide = "top" | "right" | "bottom" | "left";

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
  /** Sides with no wall in 3D, for open-plan rooms. The same line on a neighbouring room opens too. */
  openSides?: RoomSide[];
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
  /** Electrical points and the switch-to-light control lines. */
  wiring: boolean;
  /** Indicative columns and beams. Off by default: it is a planning aid, not part of the drawing. */
  structure: boolean;
  /** The floor underneath, faint, behind the one being drawn. */
  below: boolean;
}

export const DEFAULT_LAYERS: Layers = { furniture: true, openings: true, measures: true, dimensions: true, wiring: true, structure: false, below: true };

/** How the top of the building is finished in the 3D view. Flat is the usual RCC terrace; pitched is a sloped tin (metal sheet) roof. */
export type RoofStyle = "flat" | "pitched";
/** What a sloped roof is made of. Slate is the stone-slate roof of the Himachal hills: dark, layered, steeper and with deep eaves. */
export type RoofMaterial = "tin" | "slate";

export interface RoofSettings {
  style: RoofStyle;
  /** Material for sloped roofs on floors with no choice of their own. */
  material: RoofMaterial;
  /** Per-floor material, by floor id. */
  materials: Record<string, RoofMaterial>;
  /** Colour used for slate roofs; `color` is used for tin. */
  slateColor: string;
  /** Pitched roof sheet colour. */
  color: string;
  /** Pitched roof slope in degrees. */
  pitch: number;
  /** Per-floor choice for the roof over rooms with nothing above them, by floor id. Unset: the top floor follows `style`, lower floors are flat. */
  floors: Record<string, RoofStyle>;
}

export const ROOF_COLORS = [
  { name: "Green tin", value: "#2f7d4f" },
  { name: "Terracotta", value: "#b5533c" },
  { name: "Brown", value: "#7a4a2b" },
  { name: "Slate grey", value: "#6b7280" },
  { name: "Blue", value: "#3b6ea5" },
] as const;

export const SLATE_COLORS = [
  { name: "Charcoal slate", value: "#5b6269" },
  { name: "Blue-grey slate", value: "#627283" },
  { name: "Brown slate", value: "#706456" },
  { name: "Green-grey slate", value: "#68756b" },
  { name: "Weathered grey", value: "#868a8e" },
] as const;

/** The preset colours for a roof material. */
export const roofColorsFor = (m: RoofMaterial) => (m === "slate" ? SLATE_COLORS : ROOF_COLORS);

export const DEFAULT_ROOF: RoofSettings = { style: "flat", material: "tin", materials: {}, slateColor: SLATE_COLORS[0].value, color: ROOF_COLORS[0].value, pitch: 25, floors: {} };
export const MIN_ROOF_PITCH = 10;
export const MAX_ROOF_PITCH = 45;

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
  roof: RoofSettings;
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