"use client";

import { create } from "zustand";
import { ROOM_PRESETS, PX_PER_FT } from "./constants";
import { build3BhkFloor } from "./plan3bhk";
import { placeCatalogAt as applyCatalogPlacement, snapToRoomEdge } from "./placement";
import { applyTemplateToFloor, createDefaultProject } from "./templates";
import { loadProject, saveProject } from "./persistence";
import { resizeFurnitureBox, resizeRoomJoined, resizeWallJoined } from "./joinedResize";
import { straightenFloor } from "./straighten";
import { snapPx } from "./units";
import type {
  FloorPlan,
  FurniturePiece,
  MeasureLine,
  Opening,
  Project,
  Room,
  RoomType,
  Selection,
  Tool,
  UnitSystem,
  Wall,
} from "./types";

interface WallDraft {
  x1: number;
  y1: number;
}

interface MeasureDraft {
  x1: number;
  y1: number;
}

interface PlannerState {
  project: Project;
  tool: Tool;
  selection: Selection[];
  pendingRoomType: RoomType;
  pendingFurnitureId: string | null;
  placementCatalogId: string | null;
  pendingFootprint: { widthFt: number; heightFt: number; shape: "rect" | "l"; label: string } | null;
  wallDraft: WallDraft | null;
  measureDraft: MeasureDraft | null;
  stageScale: number;
  stagePos: { x: number; y: number };
  historyPast: Project[];
  historyFuture: Project[];
  fitPlanNonce: number;
  hydrated: boolean;
  requestFitToPlan: () => void;
  setTool: (tool: Tool) => void;
  hydrate: () => void;
  persist: () => void;
  pushHistory: () => void;
  undo: () => void;
  redo: () => void;
  setProjectName: (name: string) => void;
  setUnit: (unit: UnitSystem) => void;
  setNorthAngle: (deg: number) => void;
  toggleVastu: () => void;
  toggleGrid: () => void;
  toggleSnap: () => void;
  toggleSnapObjects: () => void;
  setStageView: (scale: number, pos: { x: number; y: number }) => void;
  setPlacementCatalogId: (id: string | null) => void;
  placeCatalogAt: (x: number, y: number, catalogId?: string) => void;
  placeFootprint: (widthFt: number, heightFt: number, x: number, y: number, shape?: "rect" | "l") => void;
  armFootprint: (widthFt: number, heightFt: number, shape: "rect" | "l", label: string) => void;
  consumeAt: (x: number, y: number) => boolean;
  cancelDrafts: () => void;
  setSelectionFeet: (field: "x" | "y" | "width" | "height" | "length", feet: number) => void;
  select: (selection: Selection | null) => void;
  selectMany: (items: Selection[]) => void;
  toggleSelect: (item: Selection) => void;
  moveSelection: (dx: number, dy: number) => void;
  setPendingRoom: (type: RoomType) => void;
  setPendingFurniture: (id: string | null) => void;
  activeFloor: () => FloorPlan;
  addFloor: () => void;
  removeFloor: (id: string) => void;
  setActiveFloor: (id: string) => void;
  renameFloor: (id: string, name: string) => void;
  applyTemplate: (templateId: string) => void;
  newProject: () => void;
  load3Bhk: () => void;
  rotateSelection: (degrees: number) => void;
  setSelectionRotation: (degrees: number) => void;
  flipSelection: (axis: "x" | "y") => void;
  setSelectionFill: (fill: string) => void;
  setSelectionName: (name: string) => void;
  nudgeSelection: (dxPx: number, dyPx: number, resize: boolean) => void;
  replaceProject: (project: Project) => void;
  canvasClick: (x: number, y: number) => void;
  armWall: (x: number, y: number) => void;
  finishWall: (x: number, y: number, fromDrag?: boolean) => boolean;
  updateRoom: (id: string, patch: Partial<Room>) => void;
  updateWall: (id: string, patch: Partial<Wall>) => void;
  updateOpening: (id: string, patch: Partial<Opening>) => void;
  updateFurniture: (id: string, patch: Partial<FurniturePiece>) => void;
  deleteSelection: () => void;
  duplicateSelection: () => void;
  copySelection: () => void;
  pasteClipboard: () => void;
  cutSelection: () => void;
  orderSelection: (where: "front" | "back") => void;
  straightenAll: () => void;
}

let suppressWallClick = false;

type PlanClipboard =
  | { kind: "room"; item: Room }
  | { kind: "wall"; item: Wall }
  | { kind: "opening"; item: Opening }
  | { kind: "furniture"; item: FurniturePiece }
  | { kind: "measure"; item: MeasureLine };

let planClipboard: PlanClipboard[] = [];

function focusItem(selection: Selection[]): Selection | null {
  return selection.at(-1) ?? null;
}

function sameItem(a: Selection, b: Selection) {
  return a.kind === b.kind && a.id === b.id;
}
let pasteSerial = 0;

export function nearestWallPoint(x: number, y: number, walls: Wall[]) {
  let bestX = x;
  let bestY = y;
  let best = 20;
  for (const wall of walls) {
    for (const point of [
      { x: wall.x1, y: wall.y1 },
      { x: wall.x2, y: wall.y2 },
    ]) {
      const distance = Math.hypot(point.x - x, point.y - y);
      if (distance <= best) {
        best = distance;
        bestX = point.x;
        bestY = point.y;
      }
    }
  }
  return { x: bestX, y: bestY };
}

export function orthogonalWallEnd(x1: number, y1: number, x: number, y: number, snap: boolean) {
  let x2 = snapPx(x, snap);
  let y2 = snapPx(y, snap);
  if (Math.abs(x2 - x1) >= Math.abs(y2 - y1)) y2 = y1;
  else x2 = x1;
  return { x: x2, y: y2 };
}

function wallDirection(wall: Wall) {
  return (Math.atan2(wall.y2 - wall.y1, wall.x2 - wall.x1) * 180) / Math.PI;
}

function spinEndpoints(wall: Wall, delta: number) {
  const cx = (wall.x1 + wall.x2) / 2;
  const cy = (wall.y1 + wall.y2) / 2;
  const rad = (delta * Math.PI) / 180;
  const turn = (x: number, y: number) => ({
    x: cx + (x - cx) * Math.cos(rad) - (y - cy) * Math.sin(rad),
    y: cy + (x - cx) * Math.sin(rad) + (y - cy) * Math.cos(rad),
  });
  const start = turn(wall.x1, wall.y1);
  const end = turn(wall.x2, wall.y2);
  return { x1: start.x, y1: start.y, x2: end.x, y2: end.y };
}

function rotateWallBy(wall: Wall, delta: number) {
  return spinEndpoints(wall, delta);
}

function rotateWallTo(wall: Wall, degrees: number) {
  return spinEndpoints(wall, degrees - wallDirection(wall));
}

function cloneProject(p: Project): Project {
  return structuredClone(p);
}

function withFloor(project: Project, floorId: string, fn: (f: FloorPlan) => FloorPlan): Project {
  return {
    ...project,
    floors: project.floors.map((f) => (f.id === floorId ? fn(f) : f)),
  };
}

function defaultRoomAt(type: RoomType, x: number, y: number, snap: boolean): Room {
  const preset = ROOM_PRESETS.find((p) => p.type === type) ?? ROOM_PRESETS[0];
  const w = preset.widthFt * PX_PER_FT;
  const h = preset.heightFt * PX_PER_FT;
  return {
    id: crypto.randomUUID(),
    type,
    name: preset.defaultName,
    x: snapPx(x - w / 2, snap),
    y: snapPx(y - h / 2, snap),
    width: w,
    height: h,
    rotation: 0,
  };
}

export const usePlannerStore = create<PlannerState>((set, get) => ({
  project: createDefaultProject(),
  tool: "select",
  selection: [],
  pendingRoomType: "living",
  pendingFurnitureId: null,
  placementCatalogId: null,
  pendingFootprint: null,
  wallDraft: null,
  measureDraft: null,
  stageScale: 1,
  stagePos: { x: 36, y: 28 },
  historyPast: [],
  historyFuture: [],
  fitPlanNonce: 0,
  hydrated: false,

  requestFitToPlan: () => set((s) => ({ fitPlanNonce: s.fitPlanNonce + 1 })),

  hydrate: () => {
    const project = loadProject();
    set({ project, hydrated: true, historyPast: [], historyFuture: [] });
    get().persist();
  },

  persist: () => {
    saveProject(get().project);
  },

  pushHistory: () => {
    const { project, historyPast } = get();
    set({
      historyPast: [...historyPast.slice(-49), cloneProject(project)],
      historyFuture: [],
    });
  },

  undo: () => {
    const { historyPast, project, historyFuture } = get();
    if (!historyPast.length) return;
    const prev = historyPast[historyPast.length - 1];
    set({
      project: prev,
      historyPast: historyPast.slice(0, -1),
      historyFuture: [cloneProject(project), ...historyFuture],
      selection: [],
    });
    get().persist();
  },

  redo: () => {
    const { historyFuture, project, historyPast } = get();
    if (!historyFuture.length) return;
    const next = historyFuture[0];
    set({
      project: next,
      historyFuture: historyFuture.slice(1),
      historyPast: [...historyPast, cloneProject(project)],
      selection: [],
    });
    get().persist();
  },

  setTool: (tool) =>
    set({
      tool,
      wallDraft: null,
      measureDraft: null,
      pendingFootprint: tool === "select" ? get().pendingFootprint : null,
      placementCatalogId: tool === "select" ? get().placementCatalogId : null,
      selection: tool === "select" ? get().selection : [],
    }),

  consumeAt: (x, y) => {
    const s = get();
    const armed =
      !!s.pendingFootprint ||
      !!s.placementCatalogId ||
      !!s.pendingFurnitureId ||
      (s.tool !== "select" && s.tool !== "pan" && s.tool !== "wall");
    if (!armed) return false;
    s.canvasClick(x, y);
    return true;
  },

  cancelDrafts: () =>
    set({
      pendingFootprint: null,
      placementCatalogId: null,
      pendingFurnitureId: null,
      wallDraft: null,
      measureDraft: null,
      tool: "select",
    }),

  setSelectionFeet: (field, feet) => {
    const { project } = get();
    const selection = focusItem(get().selection);
    if (!selection || !(feet > 0)) return;
    const px = feet * PX_PER_FT;
    const floor = get().activeFloor();
    const commitFloor = (next: FloorPlan) => {
      if (next === floor) return;
      get().pushHistory();
      set({ project: withFloor(project, project.activeFloorId, () => next) });
      get().persist();
    };
    if (selection.kind === "room" && field !== "length") {
      commitFloor(resizeRoomJoined(floor, selection.id, field, px));
      return;
    }
    if (selection.kind === "furniture" && field !== "length") {
      commitFloor(resizeFurnitureBox(floor, selection.id, field, px));
      return;
    }
    if (selection.kind === "opening" && (field === "width" || field === "length")) {
      const opening = floor.openings.find((o) => o.id === selection.id);
      if (!opening) return;
      get().pushHistory();
      const width = Math.max(PX_PER_FT, px);
      const dw = width - opening.width;
      const rad = (opening.rotation * Math.PI) / 180;
      get().updateOpening(opening.id, {
        width,
        x: opening.x - (dw / 2) * Math.cos(rad),
        y: opening.y - (dw / 2) * Math.sin(rad),
      });
      return;
    }
    if (selection.kind === "wall" && field === "length") {
      commitFloor(resizeWallJoined(floor, selection.id, px));
    }
  },

  setProjectName: (name) => {
    set((s) => ({ project: { ...s.project, name } }));
    get().persist();
  },

  setUnit: (unit) => set((s) => ({ project: { ...s.project, unit } })),

  setNorthAngle: (northAngle) => set((s) => ({ project: { ...s.project, northAngle } })),

  toggleVastu: () => set((s) => ({ project: { ...s.project, showVastu: !s.project.showVastu } })),

  toggleGrid: () => set((s) => ({ project: { ...s.project, showGrid: !s.project.showGrid } })),

  toggleSnap: () => set((s) => ({ project: { ...s.project, snapToGrid: !s.project.snapToGrid } })),

  toggleSnapObjects: () =>
    set((s) => ({ project: { ...s.project, snapToObjects: !s.project.snapToObjects } })),

  setStageView: (stageScale, stagePos) => set({ stageScale, stagePos }),

  setPlacementCatalogId: (placementCatalogId) =>
    set({ placementCatalogId, tool: placementCatalogId ? "select" : get().tool }),

  placeCatalogAt: (x, y, catalogIdOverride) => {
    const { project, placementCatalogId } = get();
    const catalogId = catalogIdOverride ?? placementCatalogId ?? get().pendingFurnitureId;
    if (!catalogId) return;
    const floor = get().activeFloor();
    const result = applyCatalogPlacement(catalogId, x, y, floor, {
      snapGrid: project.snapToGrid,
      snapObjects: project.snapToObjects,
    });
    if (!result) return;
    get().pushHistory();
    set((s) => ({
      project: withFloor(s.project, project.activeFloorId, () => result.floor),
      selection: result.selection ? [result.selection] : [],
      placementCatalogId: null,
      pendingFurnitureId: null,
    }));
    get().persist();
  },

  select: (selection) => set({ selection: selection ? [selection] : [] }),

  selectMany: (items) => set({ selection: items }),

  toggleSelect: (item) => {
    const current = get().selection;
    const index = current.findIndex((entry) => sameItem(entry, item));
    if (index >= 0) set({ selection: current.filter((_, i) => i !== index) });
    else set({ selection: [...current, item] });
  },

  moveSelection: (dx, dy) => {
    const items = get().selection;
    if (!items.length || (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5)) return;
    const has = (kind: Selection["kind"]) => new Set(items.filter((item) => item.kind === kind).map((item) => item.id));
    const rooms = has("room");
    const furniture = has("furniture");
    const openings = has("opening");
    const walls = has("wall");
    const measures = has("measure");
    get().pushHistory();
    set({
      project: withFloor(get().project, get().project.activeFloorId, (floor) => ({
        ...floor,
        rooms: floor.rooms.map((room) => (rooms.has(room.id) ? { ...room, x: room.x + dx, y: room.y + dy } : room)),
        furniture: floor.furniture.map((item) => (furniture.has(item.id) ? { ...item, x: item.x + dx, y: item.y + dy } : item)),
        openings: floor.openings.map((item) => (openings.has(item.id) ? { ...item, x: item.x + dx, y: item.y + dy } : item)),
        walls: floor.walls.map((wall) =>
          walls.has(wall.id)
            ? { ...wall, x1: wall.x1 + dx, y1: wall.y1 + dy, x2: wall.x2 + dx, y2: wall.y2 + dy }
            : wall,
        ),
        measures: floor.measures.map((line) =>
          measures.has(line.id)
            ? { ...line, x1: line.x1 + dx, y1: line.y1 + dy, x2: line.x2 + dx, y2: line.y2 + dy }
            : line,
        ),
      })),
    });
    get().persist();
  },

  setPendingRoom: (pendingRoomType) => set({ pendingRoomType, tool: "room" }),

  setPendingFurniture: (pendingFurnitureId) =>
    set({ pendingFurnitureId, tool: pendingFurnitureId ? "furniture" : "select" }),

  activeFloor: () => {
    const { project } = get();
    return project.floors.find((f) => f.id === project.activeFloorId) ?? project.floors[0];
  },

  addFloor: () => {
    get().pushHistory();
    const id = crypto.randomUUID();
    const level = get().project.floors.length;
    set((s) => ({
      project: {
        ...s.project,
        activeFloorId: id,
        floors: [
          ...s.project.floors,
          {
            id,
            name: level === 0 ? "First Floor" : `Floor ${level + 1}`,
            level,
            rooms: [],
            walls: [],
            openings: [],
            furniture: [],
            measures: [],
          },
        ],
      },
    }));
    get().persist();
  },

  removeFloor: (id) => {
    const { project } = get();
    if (project.floors.length <= 1) return;
    get().pushHistory();
    const floors = project.floors.filter((f) => f.id !== id);
    set({
      project: {
        ...project,
        floors,
        activeFloorId: floors[0].id,
      },
      selection: [],
    });
    get().persist();
  },

  setActiveFloor: (id) => set((s) => ({ project: { ...s.project, activeFloorId: id }, selection: [] })),

  renameFloor: (id, name) => {
    set((s) => ({
      project: withFloor(s.project, id, (f) => ({ ...f, name })),
    }));
    get().persist();
  },

  applyTemplate: (templateId) => {
    get().pushHistory();
    const { project } = get();
    set({
      project: withFloor(project, project.activeFloorId, (f) => applyTemplateToFloor(f, templateId)),
      selection: [],
    });
    get().persist();
  },

  load3Bhk: () => {
    get().pushHistory();
    const { project } = get();
    set({
      project: withFloor(project, project.activeFloorId, (f) => build3BhkFloor(f)),
      selection: [],
      tool: "select",
      pendingFootprint: null,
      placementCatalogId: null,
    });
    get().persist();
    get().requestFitToPlan();
  },

  setSelectionRotation: (degrees) => {
    const selection = focusItem(get().selection);
    if (!selection) return;
    const floor = get().activeFloor();
    const rotation = ((degrees % 360) + 360) % 360;
    get().pushHistory();
    if (selection.kind === "room") get().updateRoom(selection.id, { rotation });
    else if (selection.kind === "furniture") get().updateFurniture(selection.id, { rotation });
    else if (selection.kind === "opening") get().updateOpening(selection.id, { rotation });
    else if (selection.kind === "wall") {
      const wall = floor.walls.find((w) => w.id === selection.id);
      if (wall) get().updateWall(wall.id, rotateWallTo(wall, rotation));
    }
  },

  flipSelection: (axis) => {
    const items = get().selection;
    if (!items.length) return;
    const floor = get().activeFloor();
    get().pushHistory();
    const toggle = (item?: { flipX?: boolean; flipY?: boolean }) =>
      axis === "x" ? { flipX: !item?.flipX } : { flipY: !item?.flipY };
    for (const selection of items) {
      if (selection.kind === "room") get().updateRoom(selection.id, toggle(floor.rooms.find((r) => r.id === selection.id)));
      else if (selection.kind === "furniture") get().updateFurniture(selection.id, toggle(floor.furniture.find((f) => f.id === selection.id)));
      else if (selection.kind === "opening") get().updateOpening(selection.id, toggle(floor.openings.find((o) => o.id === selection.id)));
    }
  },

  setSelectionFill: (fill) => {
    const items = get().selection;
    if (!items.length) return;
    get().pushHistory();
    for (const selection of items) {
      if (selection.kind === "room") get().updateRoom(selection.id, { fill });
      else if (selection.kind === "furniture") get().updateFurniture(selection.id, { fill });
    }
  },

  setSelectionName: (name) => {
    const selection = focusItem(get().selection);
    if (!selection) return;
    const trimmed = name.trim();
    if (!trimmed) return;
    get().pushHistory();
    if (selection.kind === "room") get().updateRoom(selection.id, { name: trimmed });
    else if (selection.kind === "furniture") get().updateFurniture(selection.id, { name: trimmed });
    else if (selection.kind === "opening") get().updateOpening(selection.id, { label: trimmed });
  },

  nudgeSelection: (dxPx, dyPx, resize) => {
    const items = get().selection;
    const selection = focusItem(items);
    if (!selection) return;
    if (!resize) {
      const { project } = get();
      const floorId = project.activeFloorId;
      const has = (kind: Selection["kind"]) => new Set(items.filter((item) => item.kind === kind).map((item) => item.id));
      const rooms = has("room");
      const furniture = has("furniture");
      const openings = has("opening");
      const walls = has("wall");
      const measures = has("measure");
      set({
        project: withFloor(project, floorId, (floor) => ({
          ...floor,
          rooms: floor.rooms.map((room) => (rooms.has(room.id) ? { ...room, x: room.x + dxPx, y: room.y + dyPx } : room)),
          furniture: floor.furniture.map((item) => (furniture.has(item.id) ? { ...item, x: item.x + dxPx, y: item.y + dyPx } : item)),
          openings: floor.openings.map((item) => (openings.has(item.id) ? { ...item, x: item.x + dxPx, y: item.y + dyPx } : item)),
          walls: floor.walls.map((wall) =>
            walls.has(wall.id)
              ? { ...wall, x1: wall.x1 + dxPx, y1: wall.y1 + dyPx, x2: wall.x2 + dxPx, y2: wall.y2 + dyPx }
              : wall,
          ),
          measures: floor.measures.map((line) =>
            measures.has(line.id)
              ? { ...line, x1: line.x1 + dxPx, y1: line.y1 + dyPx, x2: line.x2 + dxPx, y2: line.y2 + dyPx }
              : line,
          ),
        })),
      });
      get().persist();
      return;
    }
    const floor = get().activeFloor();
    const min = 12;
    if (selection.kind === "room") {
      const room = floor.rooms.find((r) => r.id === selection.id);
      if (!room) return;
      get().updateRoom(room.id, resize ? { width: Math.max(min, room.width + dxPx), height: Math.max(min, room.height + dyPx) } : { x: room.x + dxPx, y: room.y + dyPx });
    } else if (selection.kind === "furniture") {
      const item = floor.furniture.find((f) => f.id === selection.id);
      if (!item) return;
      get().updateFurniture(item.id, resize ? { width: Math.max(min, item.width + dxPx), height: Math.max(min, item.height + dyPx) } : { x: item.x + dxPx, y: item.y + dyPx });
    } else if (selection.kind === "opening") {
      const opening = floor.openings.find((o) => o.id === selection.id);
      if (!opening) return;
      get().updateOpening(opening.id, resize ? { width: Math.max(min, opening.width + dxPx) } : { x: opening.x + dxPx, y: opening.y + dyPx });
    } else if (selection.kind === "wall") {
      const wall = floor.walls.find((w) => w.id === selection.id);
      if (!wall || resize) return;
      get().updateWall(wall.id, { x1: wall.x1 + dxPx, y1: wall.y1 + dyPx, x2: wall.x2 + dxPx, y2: wall.y2 + dyPx });
    }
  },

  rotateSelection: (degrees) => {
    const items = get().selection;
    if (!items.length) return;
    const floor = get().activeFloor();
    get().pushHistory();
    const turn = (current: number) => (current + degrees + 360) % 360;
    for (const selection of items) {
      if (selection.kind === "room") {
        const room = floor.rooms.find((r) => r.id === selection.id);
        if (room) get().updateRoom(room.id, { rotation: turn(room.rotation) });
      } else if (selection.kind === "furniture") {
        const item = floor.furniture.find((f) => f.id === selection.id);
        if (item) get().updateFurniture(item.id, { rotation: turn(item.rotation) });
      } else if (selection.kind === "opening") {
        const opening = floor.openings.find((o) => o.id === selection.id);
        if (opening) get().updateOpening(opening.id, { rotation: turn(opening.rotation) });
      } else if (selection.kind === "wall") {
        const wall = floor.walls.find((w) => w.id === selection.id);
        if (wall) get().updateWall(wall.id, rotateWallBy(wall, degrees));
      }
    }
  },

  newProject: () => {
    get().pushHistory();
    const project = createDefaultProject();
    set({
      project,
      selection: [],
      historyFuture: [],
      pendingFootprint: null,
      placementCatalogId: null,
      wallDraft: null,
      measureDraft: null,
      tool: "select",
      stageScale: 1,
      stagePos: { x: 36, y: 28 },
    });
    get().persist();
  },

  replaceProject: (project) => {
    get().pushHistory();
    set({ project, selection: [], historyFuture: [] });
    get().persist();
  },

  armFootprint: (widthFt, heightFt, shape, label) =>
    set({
      pendingFootprint: { widthFt, heightFt, shape, label },
      placementCatalogId: null,
      tool: "select",
    }),

  placeFootprint: (widthFt, heightFt, x, y, shape = "rect") => {
    get().pushHistory();
    const snap = get().project.snapToGrid;
    const w = widthFt * PX_PER_FT;
    const h = heightFt * PX_PER_FT;
    const originX = Math.max(PX_PER_FT, snapPx(x - w / 2, snap));
    const originY = Math.max(PX_PER_FT, snapPx(y - h / 2, snap));
    const mk = (name: string, rx: number, ry: number, rw: number, rh: number): Room => ({
      id: crypto.randomUUID(),
      type: "other",
      name,
      x: rx,
      y: ry,
      width: rw,
      height: rh,
      rotation: 0,
    });
    const rooms: Room[] =
      shape === "l"
        ? [
            mk(`${widthFt}×${heightFt}`, originX, originY, w * 0.62, h),
            mk(`${widthFt}×${heightFt} wing`, originX + w * 0.62, originY, w * 0.38, h * 0.55),
          ]
        : [mk(`${widthFt}' × ${heightFt}'`, originX, originY, w, h)];
    const floorId = get().project.activeFloorId;
    set((s) => ({
      project: withFloor(s.project, floorId, (f) => ({ ...f, rooms: [...f.rooms, ...rooms] })),
      selection: [{ kind: "room", id: rooms[0].id }],
      tool: "select",
      pendingFootprint: null,
    }));
    get().persist();
  },

  armWall: (x, y) => {
    const snap = get().project.snapToGrid;
    const snapped = nearestWallPoint(snapPx(x, snap), snapPx(y, snap), get().activeFloor().walls);
    set({ wallDraft: { x1: snapped.x, y1: snapped.y } });
  },

  finishWall: (x, y, fromDrag = false) => {
    const { wallDraft, project } = get();
    if (!wallDraft) return false;
    let end = orthogonalWallEnd(wallDraft.x1, wallDraft.y1, x, y, project.snapToGrid);
    const raw = Math.hypot(x - wallDraft.x1, y - wallDraft.y1);
    if (Math.hypot(end.x - wallDraft.x1, end.y - wallDraft.y1) < 1 && raw > 8) {
      const step = PX_PER_FT;
      if (Math.abs(x - wallDraft.x1) >= Math.abs(y - wallDraft.y1)) {
        end = { x: wallDraft.x1 + Math.sign(x - wallDraft.x1 || 1) * step, y: wallDraft.y1 };
      } else {
        end = { x: wallDraft.x1, y: wallDraft.y1 + Math.sign(y - wallDraft.y1 || 1) * step };
      }
    }
    end = nearestWallPoint(end.x, end.y, get().activeFloor().walls);
    if (Math.hypot(end.x - wallDraft.x1, end.y - wallDraft.y1) < PX_PER_FT / 2) return false;
    get().pushHistory();
    const wall: Wall = {
      id: crypto.randomUUID(),
      x1: wallDraft.x1,
      y1: wallDraft.y1,
      x2: end.x,
      y2: end.y,
      thickness: 12,
    };
    if (fromDrag) suppressWallClick = true;
    set((s) => ({
      wallDraft: null,
      project: withFloor(s.project, project.activeFloorId, (f) => ({ ...f, walls: [...f.walls, wall] })),
      selection: [{ kind: "wall", id: wall.id }],
    }));
    get().persist();
    return true;
  },

  canvasClick: (x, y) => {
    const {
      tool,
      project,
      pendingRoomType,
      pendingFurnitureId,
      placementCatalogId,
      wallDraft,
      measureDraft,
    } = get();

    if (get().pendingFootprint) {
      const fp = get().pendingFootprint!;
      get().placeFootprint(fp.widthFt, fp.heightFt, x, y, fp.shape);
      return;
    }

    if (placementCatalogId || pendingFurnitureId) {
      get().placeCatalogAt(x, y);
      return;
    }

    const snap = project.snapToGrid;
    const floorId = project.activeFloorId;
    const sx = snapPx(x, snap);
    const sy = snapPx(y, snap);

    if (tool === "room") {
      get().pushHistory();
      const room = defaultRoomAt(pendingRoomType, sx, sy, snap);
      set((s) => ({
        project: withFloor(s.project, floorId, (f) => ({ ...f, rooms: [...f.rooms, room] })),
        selection: [{ kind: "room", id: room.id }],
      }));
      get().persist();
      return;
    }

    if (tool === "door" || tool === "window") {
      get().pushHistory();
      const width = tool === "door" ? 3 * PX_PER_FT : 4 * PX_PER_FT;
      let x = sx;
      let y = sy;
      let rotation = 0;
      if (project.snapToObjects) {
        const edge = snapToRoomEdge(sx, sy, get().activeFloor());
        x = edge.x - width / 2;
        y = edge.y;
        rotation = edge.rotation;
      }
      const opening: Opening = {
        id: crypto.randomUUID(),
        catalogId: tool === "door" ? "door-single" : "win-standard",
        type: tool === "door" ? "door" : "window",
        style: tool === "door" ? "single" : "standard",
        label: tool === "door" ? "Single Door" : "Window",
        x,
        y,
        width,
        rotation,
      };
      set((s) => ({
        project: withFloor(s.project, floorId, (f) => ({
          ...f,
          openings: [...f.openings, opening],
        })),
        selection: [{ kind: "opening", id: opening.id }],
      }));
      get().persist();
      return;
    }

    if (tool === "wall") {
      if (suppressWallClick) {
        suppressWallClick = false;
        return;
      }
      if (!wallDraft) {
        get().armWall(sx, sy);
        return;
      }
      get().finishWall(sx, sy);
      return;
    }

    if (tool === "measure") {
      if (!measureDraft) {
        set({ measureDraft: { x1: sx, y1: sy } });
        return;
      }
      get().pushHistory();
      const line: MeasureLine = {
        id: crypto.randomUUID(),
        x1: measureDraft.x1,
        y1: measureDraft.y1,
        x2: sx,
        y2: sy,
      };
      set((s) => ({
        measureDraft: null,
        project: withFloor(s.project, floorId, (f) => ({
          ...f,
          measures: [...f.measures, line],
        })),
        selection: [{ kind: "measure", id: line.id }],
      }));
      get().persist();
    }
  },

  updateRoom: (id, patch) => {
    const { project } = get();
    set({
      project: withFloor(project, project.activeFloorId, (f) => ({
        ...f,
        rooms: f.rooms.map((r) => (r.id === id ? { ...r, ...patch } : r)),
      })),
    });
    get().persist();
  },

  updateWall: (id, patch) => {
    const { project } = get();
    set({
      project: withFloor(project, project.activeFloorId, (f) => ({
        ...f,
        walls: f.walls.map((w) => (w.id === id ? { ...w, ...patch } : w)),
      })),
    });
    get().persist();
  },

  updateOpening: (id, patch) => {
    const { project } = get();
    set({
      project: withFloor(project, project.activeFloorId, (f) => ({
        ...f,
        openings: f.openings.map((o) => (o.id === id ? { ...o, ...patch } : o)),
      })),
    });
    get().persist();
  },

  updateFurniture: (id, patch) => {
    const { project } = get();
    set({
      project: withFloor(project, project.activeFloorId, (f) => ({
        ...f,
        furniture: f.furniture.map((p) => (p.id === id ? { ...p, ...patch } : p)),
      })),
    });
    get().persist();
  },

  deleteSelection: () => {
    const { selection, project } = get();
    if (!selection.length) return;
    const has = (kind: Selection["kind"]) => new Set(selection.filter((item) => item.kind === kind).map((item) => item.id));
    const rooms = has("room");
    const walls = has("wall");
    const openings = has("opening");
    const furniture = has("furniture");
    const measures = has("measure");
    get().pushHistory();
    set({
      selection: [],
      project: withFloor(project, project.activeFloorId, (floor) => ({
        ...floor,
        rooms: floor.rooms.filter((item) => !rooms.has(item.id)),
        walls: floor.walls.filter((item) => !walls.has(item.id)),
        openings: floor.openings.filter((item) => !openings.has(item.id)),
        furniture: floor.furniture.filter((item) => !furniture.has(item.id)),
        measures: floor.measures.filter((item) => !measures.has(item.id)),
      })),
    });
    get().persist();
  },

  duplicateSelection: () => {
    get().copySelection();
    if (planClipboard.length) get().pasteClipboard();
  },

  copySelection: () => {
    const { selection } = get();
    if (!selection.length) return;
    const floor = get().activeFloor();
    pasteSerial = 0;
    const copies: PlanClipboard[] = [];
    for (const picked of selection) {
      if (picked.kind === "room") {
        const item = floor.rooms.find((room) => room.id === picked.id);
        if (item) copies.push({ kind: "room", item: structuredClone(item) });
      } else if (picked.kind === "furniture") {
        const item = floor.furniture.find((piece) => piece.id === picked.id);
        if (item) copies.push({ kind: "furniture", item: structuredClone(item) });
      } else if (picked.kind === "opening") {
        const item = floor.openings.find((opening) => opening.id === picked.id);
        if (item) copies.push({ kind: "opening", item: structuredClone(item) });
      } else if (picked.kind === "wall") {
        const item = floor.walls.find((wall) => wall.id === picked.id);
        if (item) copies.push({ kind: "wall", item: structuredClone(item) });
      } else if (picked.kind === "measure") {
        const item = floor.measures.find((line) => line.id === picked.id);
        if (item) copies.push({ kind: "measure", item: structuredClone(item) });
      }
    }
    planClipboard = copies;
  },

  pasteClipboard: () => {
    if (!planClipboard.length) return;
    pasteSerial += 1;
    const shift = pasteSerial * PX_PER_FT;
    const floorId = get().project.activeFloorId;
    const picked: Selection[] = [];
    get().pushHistory();
    set((s) => ({
      project: withFloor(s.project, floorId, (floor) => {
        let next = floor;
        for (const entry of planClipboard) {
          const id = crypto.randomUUID();
          picked.push({ kind: entry.kind, id });
          if (entry.kind === "room") {
            next = { ...next, rooms: [...next.rooms, { ...entry.item, id, x: entry.item.x + shift, y: entry.item.y + shift, name: `${entry.item.name} copy` }] };
          } else if (entry.kind === "furniture") {
            next = { ...next, furniture: [...next.furniture, { ...entry.item, id, x: entry.item.x + shift, y: entry.item.y + shift }] };
          } else if (entry.kind === "opening") {
            next = { ...next, openings: [...next.openings, { ...entry.item, id, x: entry.item.x + shift, y: entry.item.y + shift }] };
          } else if (entry.kind === "wall") {
            next = {
              ...next,
              walls: [...next.walls, { ...entry.item, id, x1: entry.item.x1 + shift, y1: entry.item.y1 + shift, x2: entry.item.x2 + shift, y2: entry.item.y2 + shift }],
            };
          } else {
            next = {
              ...next,
              measures: [...next.measures, { ...entry.item, id, x1: entry.item.x1 + shift, y1: entry.item.y1 + shift, x2: entry.item.x2 + shift, y2: entry.item.y2 + shift }],
            };
          }
        }
        return next;
      }),
      selection: picked,
    }));
    get().persist();
  },

  cutSelection: () => {
    get().copySelection();
    if (planClipboard.length) get().deleteSelection();
  },

  straightenAll: () => {
    const floor = get().activeFloor();
    const next = straightenFloor(floor);
    get().pushHistory();
    set({ project: withFloor(get().project, get().project.activeFloorId, () => next) });
    get().persist();
  },

  orderSelection: (where) => {
    const { project } = get();
    const selection = focusItem(get().selection);
    if (!selection) return;
    const floor = get().activeFloor();
    const move = <T extends { id: string }>(list: T[]) => {
      const index = list.findIndex((item) => item.id === selection.id);
      if (index < 0) return list;
      const next = list.slice();
      const [item] = next.splice(index, 1);
      if (where === "front") next.push(item);
      else next.unshift(item);
      return next;
    };
    let next = floor;
    if (selection.kind === "room") next = { ...floor, rooms: move(floor.rooms) };
    else if (selection.kind === "furniture") next = { ...floor, furniture: move(floor.furniture) };
    else if (selection.kind === "opening") next = { ...floor, openings: move(floor.openings) };
    else if (selection.kind === "wall") next = { ...floor, walls: move(floor.walls) };
    else if (selection.kind === "measure") next = { ...floor, measures: move(floor.measures) };
    else return;
    get().pushHistory();
    set({ project: withFloor(project, project.activeFloorId, () => next) });
    get().persist();
  },
}));