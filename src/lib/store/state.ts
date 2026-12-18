import type { AlignMode } from "@/lib/geometry/transform";
import type {
  FloorPlan,
  FurniturePiece,
  Layers,
  Opening,
  Project,
  Room,
  RoofSettings,
  RoomSide,
  RoomType,
  Selection,
  Tool,
  UnitSystem,
  Wall,
  MeasureLine,
} from "@/lib/types";

export interface Point {
  x1: number;
  y1: number;
}

export interface Footprint {
  widthFt: number;
  heightFt: number;
  shape: "rect" | "l";
  label: string;
}

/** What undo restores. Settings such as units and grid are deliberately not part of history. */
export interface HistoryEntry {
  floors: FloorPlan[];
  activeFloorId: string;
  /** Present only for edits that also turn the compass (rotating the whole plan). */
  northAngle?: number;
}

export type SizeField = "x" | "y" | "width" | "height" | "length";

export interface PlannerState {
  project: Project;
  tool: Tool;
  selection: Selection[];
  pendingRoomType: RoomType;
  placementCatalogId: string | null;
  pendingFootprint: Footprint | null;
  wallDraft: Point | null;
  measureDraft: Point | null;
  stageScale: number;
  stagePos: { x: number; y: number };
  historyPast: HistoryEntry[];
  historyFuture: HistoryEntry[];
  fitPlanNonce: number;
  hydrated: boolean;
  saveError: string | null;

  // session
  hydrate: () => void;
  setSaveError: (reason: string | null) => void;
  requestFitToPlan: () => void;
  setStageView: (scale: number, pos: { x: number; y: number }) => void;
  setTool: (tool: Tool) => void;
  cancelDrafts: () => void;

  // history
  pushHistory: () => void;
  undo: () => void;
  redo: () => void;

  // project
  setProjectName: (name: string) => void;
  setUnit: (unit: UnitSystem) => void;
  setNorthAngle: (deg: number) => void;
  toggleVastu: () => void;
  toggleGrid: () => void;
  toggleSnap: () => void;
  toggleSnapObjects: () => void;
  newProject: () => void;
  replaceProject: (project: Project) => void;

  // floors
  activeFloor: () => FloorPlan;
  addFloor: () => void;
  removeFloor: (id: string) => void;
  setActiveFloor: (id: string) => void;
  renameFloor: (id: string, name: string) => void;
  applyTemplate: (templateId: string) => void;
  /** Add the typical electrical points every room is missing. Returns how many were added. */
  addWiringPoints: () => number;
  /** Turn enclosed wall loops into rooms and type untyped rooms, on every floor, as one undo step. */
  detectRooms: () => { added: number; retyped: number };
  /** Line every floor up with the lowest one, as one undo step. Returns how many floors moved. */
  alignFloors: () => number;
  load3Bhk: () => void;
  straightenAll: () => void;

  // placement and drawing
  setPendingRoom: (type: RoomType) => void;
  setPlacementCatalogId: (id: string | null) => void;
  armFootprint: (widthFt: number, heightFt: number, shape: "rect" | "l", label: string) => void;
  placeCatalogAt: (x: number, y: number, catalogId?: string) => void;
  placeFootprint: (widthFt: number, heightFt: number, x: number, y: number, shape?: "rect" | "l") => void;
  consumeAt: (x: number, y: number) => boolean;
  canvasClick: (x: number, y: number) => void;
  armWall: (x: number, y: number) => void;
  finishWall: (x: number, y: number, fromDrag?: boolean) => boolean;
  /** True once after a drag-drawn wall or measure, so its trailing click event can be ignored. */
  consumeDrawClick: () => boolean;
  armMeasure: (x: number, y: number) => void;
  /** Where a measure line would end for a pointer at (x, y): snapped, and locked to an axis when `ortho`. */
  measureEnd: (x: number, y: number, ortho?: boolean) => { x: number; y: number };
  finishMeasure: (x: number, y: number, fromDrag?: boolean, ortho?: boolean) => boolean;

  // selection
  select: (selection: Selection | null) => void;
  selectMany: (items: Selection[]) => void;
  selectAll: () => void;
  toggleSelect: (item: Selection) => void;

  // editing the selection
  moveSelection: (dx: number, dy: number) => void;
  nudgeSelection: (dxPx: number, dyPx: number, resize: boolean, newStep?: boolean) => void;
  rotateSelection: (degrees: number) => void;
  alignSelection: (mode: AlignMode) => void;
  distributeSelection: (axis: "x" | "y") => void;
  toggleLockSelection: () => void;
  toggleLayer: (layer: keyof Layers) => void;
  /** Change the 3D roof. A display setting: not part of undo history. */
  setRoof: (patch: Partial<RoofSettings>) => void;
  /** After dragging an opening, seat it on the nearest wall or room edge. */
  settleOpening: (id: string) => void;
  /** Rotate every floor clockwise and turn the compass with it. */
  rotatePlan: (degrees: number) => void;
  /** Turn the plan so the compass north points up the screen. */
  alignNorthUp: () => void;
  setSelectionRotation: (degrees: number) => void;
  flipSelection: (axis: "x" | "y") => void;
  /** Turn the 3D wall on one side of the selected rooms off or on. */
  toggleRoomSide: (side: RoomSide) => void;
  setSelectionFill: (fill: string) => void;
  setSelectionName: (name: string) => void;
  setSelectionFeet: (field: SizeField, feet: number) => void;
  orderSelection: (where: "front" | "back") => void;
  deleteSelection: () => void;
  duplicateSelection: () => void;
  copySelection: () => void;
  /** Paste centred on `at` (plan coordinates), or offset from the originals when omitted. */
  pasteClipboard: (at?: { x: number; y: number }) => void;
  cutSelection: () => void;

  // gesture-level item updates. Callers push history once per gesture.
  updateRoom: (id: string, patch: Partial<Room>) => void;
  updateWall: (id: string, patch: Partial<Wall>) => void;
  updateOpening: (id: string, patch: Partial<Opening>) => void;
  updateMeasure: (id: string, patch: Partial<MeasureLine>) => void;
  updateFurniture: (id: string, patch: Partial<FurniturePiece>) => void;
}

