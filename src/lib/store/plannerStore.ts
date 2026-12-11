"use client";

import { create } from "zustand";
import { DEFAULT_STAGE_POS, HISTORY_LIMIT, MIN_BOX_PX, PX_PER_FT, ROOM_PRESETS } from "@/lib/constants";
import { newId } from "@/lib/id";
import { build3BhkFloor } from "@/lib/plans/plan3bhk";
import { applyTemplateToFloor, createDefaultProject } from "@/lib/plans/templates";
import { placeCatalogAt as applyCatalogPlacement } from "@/lib/geometry/placement";
import { resizeFurnitureBox, resizeRoomJoined, resizeWallJoined } from "@/lib/geometry/joinedResize";
import { straightenFloor } from "@/lib/geometry/straighten";
import { nearestWallPoint, orthogonalWallEnd, rotateWallBy, rotateWallTo } from "@/lib/geometry/walls";
import { loadProject } from "@/lib/storage/persistence";
import { snapPx } from "@/lib/units";
import {
  collectItems,
  pasteItems,
  removeItems,
  reorderItem,
  translateItems,
  type ClipboardEntry,
} from "./selectionOps";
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
} from "@/lib/types";

export { nearestWallPoint, orthogonalWallEnd } from "@/lib/geometry/walls";

interface Point {
  x1: number;
  y1: number;
}

interface Footprint {
  widthFt: number;
  heightFt: number;
  shape: "rect" | "l";
  label: string;
}

/** What undo restores. Settings such as units and grid are deliberately not part of history. */
interface HistoryEntry {
  floors: FloorPlan[];
  activeFloorId: string;
}

type SizeField = "x" | "y" | "width" | "height" | "length";

interface PlannerState {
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

  // selection
  select: (selection: Selection | null) => void;
  selectMany: (items: Selection[]) => void;
  toggleSelect: (item: Selection) => void;

  // editing the selection
  moveSelection: (dx: number, dy: number) => void;
  nudgeSelection: (dxPx: number, dyPx: number, resize: boolean, newStep?: boolean) => void;
  rotateSelection: (degrees: number) => void;
  setSelectionRotation: (degrees: number) => void;
  flipSelection: (axis: "x" | "y") => void;
  setSelectionFill: (fill: string) => void;
  setSelectionName: (name: string) => void;
  setSelectionFeet: (field: SizeField, feet: number) => void;
  orderSelection: (where: "front" | "back") => void;
  deleteSelection: () => void;
  duplicateSelection: () => void;
  copySelection: () => void;
  pasteClipboard: () => void;
  cutSelection: () => void;

  // gesture-level item updates. Callers push history once per gesture.
  updateRoom: (id: string, patch: Partial<Room>) => void;
  updateWall: (id: string, patch: Partial<Wall>) => void;
  updateOpening: (id: string, patch: Partial<Opening>) => void;
  updateFurniture: (id: string, patch: Partial<FurniturePiece>) => void;
}

/** A click that ends a wall drag must not also start the next wall. */
let suppressWallClick = false;

let clipboard: ClipboardEntry[] = [];
let pasteSerial = 0;

const FLOOR_NAMES = ["Ground Floor", "First Floor", "Second Floor", "Third Floor", "Fourth Floor", "Fifth Floor"];

export function floorNameForLevel(level: number): string {
  return FLOOR_NAMES[level] ?? `Floor ${level}`;
}

function focusItem(selection: Selection[]): Selection | null {
  return selection.at(-1) ?? null;
}

function sameItem(a: Selection, b: Selection) {
  return a.kind === b.kind && a.id === b.id;
}

function withFloor(project: Project, floorId: string, fn: (f: FloorPlan) => FloorPlan): Project {
  return {
    ...project,
    floors: project.floors.map((f) => (f.id === floorId ? fn(f) : f)),
  };
}

interface Patchers {
  room?: (item: Room) => Partial<Room>;
  furniture?: (item: FurniturePiece) => Partial<FurniturePiece>;
  opening?: (item: Opening) => Partial<Opening>;
  wall?: (item: Wall) => Partial<Wall>;
}

/** Apply a per-kind patch to every selected item in one pass. */
function patchItems(floor: FloorPlan, items: Selection[], patch: Patchers): FloorPlan {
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

function defaultRoomAt(type: RoomType, x: number, y: number, snap: boolean): Room {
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

const CLEAN_SESSION = {
  selection: [] as Selection[],
  historyPast: [] as HistoryEntry[],
  historyFuture: [] as HistoryEntry[],
  pendingFootprint: null,
  placementCatalogId: null,
  wallDraft: null,
  measureDraft: null,
  tool: "select" as Tool,
};

export const usePlannerStore = create<PlannerState>((set, get) => {
  /** Replace the active floor. Pass `history: true` for a discrete, undoable action. */
  const editFloor = (fn: (floor: FloorPlan) => FloorPlan, options: { history?: boolean; selection?: Selection[] } = {}) => {
    if (options.history) get().pushHistory();
    set((s) => ({
      project: withFloor(s.project, s.project.activeFloorId, fn),
      ...(options.selection ? { selection: options.selection } : {}),
    }));
  };

  const restore = (entry: HistoryEntry, project: Project): Project => ({
    ...project,
    floors: entry.floors,
    activeFloorId: entry.floors.some((f) => f.id === entry.activeFloorId) ? entry.activeFloorId : entry.floors[0].id,
  });

  const snapshot = (project: Project): HistoryEntry => ({ floors: project.floors, activeFloorId: project.activeFloorId });

  return {
    project: createDefaultProject(),
    tool: "select",
    selection: [],
    pendingRoomType: "living",
    placementCatalogId: null,
    pendingFootprint: null,
    wallDraft: null,
    measureDraft: null,
    stageScale: 1,
    stagePos: { ...DEFAULT_STAGE_POS },
    historyPast: [],
    historyFuture: [],
    fitPlanNonce: 0,
    hydrated: false,
    saveError: null,

    // ---- session ----

    hydrate: () => set({ ...CLEAN_SESSION, project: loadProject(), hydrated: true }),

    setSaveError: (saveError) => set({ saveError }),

    requestFitToPlan: () => set((s) => ({ fitPlanNonce: s.fitPlanNonce + 1 })),

    setStageView: (stageScale, stagePos) => set({ stageScale, stagePos }),

    setTool: (tool) =>
      set((s) => ({
        tool,
        wallDraft: null,
        measureDraft: null,
        pendingFootprint: tool === "select" ? s.pendingFootprint : null,
        placementCatalogId: tool === "select" ? s.placementCatalogId : null,
        selection: tool === "select" ? s.selection : [],
      })),

    cancelDrafts: () =>
      set({
        pendingFootprint: null,
        placementCatalogId: null,
        wallDraft: null,
        measureDraft: null,
        tool: "select",
      }),

    // ---- history ----

    pushHistory: () =>
      set((s) => ({
        historyPast: [...s.historyPast.slice(-(HISTORY_LIMIT - 1)), snapshot(s.project)],
        historyFuture: [],
      })),

    undo: () => {
      const { historyPast, historyFuture, project } = get();
      const prev = historyPast.at(-1);
      if (!prev) return;
      set({
        project: restore(prev, project),
        historyPast: historyPast.slice(0, -1),
        historyFuture: [snapshot(project), ...historyFuture],
        selection: [],
      });
    },

    redo: () => {
      const { historyPast, historyFuture, project } = get();
      const next = historyFuture[0];
      if (!next) return;
      set({
        project: restore(next, project),
        historyFuture: historyFuture.slice(1),
        historyPast: [...historyPast, snapshot(project)],
        selection: [],
      });
    },

    // ---- project ----

    setProjectName: (name) => set((s) => ({ project: { ...s.project, name: name.trim().slice(0, 80) || s.project.name } })),
    setUnit: (unit) => set((s) => ({ project: { ...s.project, unit } })),
    setNorthAngle: (northAngle) => set((s) => ({ project: { ...s.project, northAngle: ((northAngle % 360) + 360) % 360 } })),
    toggleVastu: () => set((s) => ({ project: { ...s.project, showVastu: !s.project.showVastu } })),
    toggleGrid: () => set((s) => ({ project: { ...s.project, showGrid: !s.project.showGrid } })),
    toggleSnap: () => set((s) => ({ project: { ...s.project, snapToGrid: !s.project.snapToGrid } })),
    toggleSnapObjects: () => set((s) => ({ project: { ...s.project, snapToObjects: !s.project.snapToObjects } })),

    newProject: () =>
      set({ ...CLEAN_SESSION, project: createDefaultProject(), stageScale: 1, stagePos: { ...DEFAULT_STAGE_POS } }),

    replaceProject: (project) => set({ ...CLEAN_SESSION, project }),

    // ---- floors ----

    activeFloor: () => {
      const { project } = get();
      return project.floors.find((f) => f.id === project.activeFloorId) ?? project.floors[0];
    },

    addFloor: () => {
      get().pushHistory();
      const id = newId();
      set((s) => {
        const level = Math.max(-1, ...s.project.floors.map((f) => f.level)) + 1;
        const floor: FloorPlan = {
          id,
          name: floorNameForLevel(level),
          level,
          rooms: [],
          walls: [],
          openings: [],
          furniture: [],
          measures: [],
        };
        return { project: { ...s.project, activeFloorId: id, floors: [...s.project.floors, floor] }, selection: [] };
      });
    },

    removeFloor: (id) => {
      const { project } = get();
      if (project.floors.length <= 1) return;
      const index = project.floors.findIndex((f) => f.id === id);
      if (index < 0) return;
      get().pushHistory();
      const floors = project.floors.filter((f) => f.id !== id);
      const activeFloorId =
        project.activeFloorId === id ? floors[Math.min(index, floors.length - 1)].id : project.activeFloorId;
      set({ project: { ...project, floors, activeFloorId }, selection: [], wallDraft: null, measureDraft: null });
    },

    setActiveFloor: (id) =>
      set((s) =>
        s.project.floors.some((f) => f.id === id)
          ? { project: { ...s.project, activeFloorId: id }, selection: [], wallDraft: null, measureDraft: null }
          : {},
      ),

    renameFloor: (id, name) => {
      const trimmed = name.trim().slice(0, 60);
      if (!trimmed) return;
      set((s) => ({ project: withFloor(s.project, id, (f) => ({ ...f, name: trimmed })) }));
    },

    applyTemplate: (templateId) => {
      editFloor((f) => applyTemplateToFloor(f, templateId), { history: true, selection: [] });
      get().requestFitToPlan();
    },

    load3Bhk: () => {
      editFloor((f) => build3BhkFloor(f), { history: true, selection: [] });
      set({ tool: "select", pendingFootprint: null, placementCatalogId: null });
      get().requestFitToPlan();
    },

    straightenAll: () => editFloor(straightenFloor, { history: true }),

    // ---- placement and drawing ----

    setPendingRoom: (pendingRoomType) => set({ pendingRoomType, tool: "room" }),

    setPlacementCatalogId: (placementCatalogId) =>
      set((s) => ({ placementCatalogId, tool: placementCatalogId ? "select" : s.tool })),

    armFootprint: (widthFt, heightFt, shape, label) =>
      set({ pendingFootprint: { widthFt, heightFt, shape, label }, placementCatalogId: null, tool: "select" }),

    placeCatalogAt: (x, y, catalogIdOverride) => {
      const { project, placementCatalogId } = get();
      const catalogId = catalogIdOverride ?? placementCatalogId;
      if (!catalogId) return;
      const result = applyCatalogPlacement(catalogId, x, y, get().activeFloor(), {
        snapGrid: project.snapToGrid,
        snapObjects: project.snapToObjects,
      });
      if (!result) return;
      get().pushHistory();
      set((s) => ({
        project: withFloor(s.project, s.project.activeFloorId, () => result.floor),
        selection: [result.selection],
        placementCatalogId: null,
      }));
    },

    placeFootprint: (widthFt, heightFt, x, y, shape = "rect") => {
      const snap = get().project.snapToGrid;
      const w = widthFt * PX_PER_FT;
      const h = heightFt * PX_PER_FT;
      const originX = Math.max(PX_PER_FT, snapPx(x - w / 2, snap));
      const originY = Math.max(PX_PER_FT, snapPx(y - h / 2, snap));
      const mk = (name: string, rx: number, ry: number, rw: number, rh: number): Room => ({
        id: newId(),
        type: "other",
        name,
        x: rx,
        y: ry,
        width: rw,
        height: rh,
        rotation: 0,
      });
      const rooms =
        shape === "l"
          ? [
              mk(`${widthFt}×${heightFt}`, originX, originY, w * 0.62, h),
              mk(`${widthFt}×${heightFt} wing`, originX + w * 0.62, originY, w * 0.38, h * 0.55),
            ]
          : [mk(`${widthFt}' × ${heightFt}'`, originX, originY, w, h)];
      editFloor((f) => ({ ...f, rooms: [...f.rooms, ...rooms] }), {
        history: true,
        selection: [{ kind: "room", id: rooms[0].id }],
      });
      set({ tool: "select", pendingFootprint: null });
    },

    consumeAt: (x, y) => {
      const s = get();
      const armed = !!s.pendingFootprint || !!s.placementCatalogId || (s.tool !== "select" && s.tool !== "pan" && s.tool !== "wall");
      if (!armed) return false;
      s.canvasClick(x, y);
      return true;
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
        // snapping collapsed a short drag to nothing; keep one grid step in the dragged direction
        if (Math.abs(x - wallDraft.x1) >= Math.abs(y - wallDraft.y1)) {
          end = { x: wallDraft.x1 + Math.sign(x - wallDraft.x1 || 1) * PX_PER_FT, y: wallDraft.y1 };
        } else {
          end = { x: wallDraft.x1, y: wallDraft.y1 + Math.sign(y - wallDraft.y1 || 1) * PX_PER_FT };
        }
      }
      end = nearestWallPoint(end.x, end.y, get().activeFloor().walls);
      if (Math.hypot(end.x - wallDraft.x1, end.y - wallDraft.y1) < PX_PER_FT / 2) return false;
      const wall: Wall = { id: newId(), x1: wallDraft.x1, y1: wallDraft.y1, x2: end.x, y2: end.y, thickness: 12 };
      if (fromDrag) suppressWallClick = true;
      editFloor((f) => ({ ...f, walls: [...f.walls, wall] }), { history: true, selection: [{ kind: "wall", id: wall.id }] });
      set({ wallDraft: null });
      return true;
    },

    canvasClick: (x, y) => {
      const { tool, project, pendingRoomType, placementCatalogId, wallDraft, measureDraft, pendingFootprint } = get();

      if (pendingFootprint) {
        get().placeFootprint(pendingFootprint.widthFt, pendingFootprint.heightFt, x, y, pendingFootprint.shape);
        return;
      }
      if (placementCatalogId) {
        get().placeCatalogAt(x, y);
        return;
      }

      const snap = project.snapToGrid;
      const sx = snapPx(x, snap);
      const sy = snapPx(y, snap);

      switch (tool) {
        case "room": {
          const room = defaultRoomAt(pendingRoomType, sx, sy, snap);
          editFloor((f) => ({ ...f, rooms: [...f.rooms, room] }), {
            history: true,
            selection: [{ kind: "room", id: room.id }],
          });
          return;
        }
        case "door":
        case "window":
          get().placeCatalogAt(x, y, tool === "door" ? "door-single" : "win-standard");
          return;
        case "wall": {
          if (suppressWallClick) {
            suppressWallClick = false;
            return;
          }
          if (!wallDraft) get().armWall(sx, sy);
          else get().finishWall(sx, sy);
          return;
        }
        case "measure": {
          if (!measureDraft) {
            set({ measureDraft: { x1: sx, y1: sy } });
            return;
          }
          const line: MeasureLine = { id: newId(), x1: measureDraft.x1, y1: measureDraft.y1, x2: sx, y2: sy };
          editFloor((f) => ({ ...f, measures: [...f.measures, line] }), {
            history: true,
            selection: [{ kind: "measure", id: line.id }],
          });
          set({ measureDraft: null });
          return;
        }
      }
    },

    // ---- selection ----

    select: (selection) => set({ selection: selection ? [selection] : [] }),

    selectMany: (items) => set({ selection: items }),

    toggleSelect: (item) =>
      set((s) =>
        s.selection.some((entry) => sameItem(entry, item))
          ? { selection: s.selection.filter((entry) => !sameItem(entry, item)) }
          : { selection: [...s.selection, item] },
      ),

    // ---- editing the selection ----

    moveSelection: (dx, dy) => {
      const { selection } = get();
      if (!selection.length || (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5)) return;
      editFloor((f) => translateItems(f, selection, dx, dy), { history: true });
    },

    nudgeSelection: (dxPx, dyPx, resize, newStep = true) => {
      const { selection } = get();
      const target = focusItem(selection);
      if (!target) return;
      if (!resize) {
        editFloor((f) => translateItems(f, selection, dxPx, dyPx), { history: newStep });
        return;
      }
      const grow = (n: number, d: number) => Math.max(MIN_BOX_PX, n + d);
      const patch: Patchers = {
        room: (r) => ({ width: grow(r.width, dxPx), height: grow(r.height, dyPx) }),
        furniture: (r) => ({ width: grow(r.width, dxPx), height: grow(r.height, dyPx) }),
        opening: (r) => ({ width: grow(r.width, dxPx) }),
      };
      if (target.kind === "wall" || target.kind === "measure") return;
      editFloor((f) => patchItems(f, [target], patch), { history: newStep });
    },

    rotateSelection: (degrees) => {
      const { selection } = get();
      if (!selection.length) return;
      const turn = (current: number) => (((current + degrees) % 360) + 360) % 360;
      editFloor(
        (f) =>
          patchItems(f, selection, {
            room: (r) => ({ rotation: turn(r.rotation) }),
            furniture: (r) => ({ rotation: turn(r.rotation) }),
            opening: (r) => ({ rotation: turn(r.rotation) }),
            wall: (w) => rotateWallBy(w, degrees),
          }),
        { history: true },
      );
    },

    setSelectionRotation: (degrees) => {
      const target = focusItem(get().selection);
      if (!target || !Number.isFinite(degrees)) return;
      const rotation = ((degrees % 360) + 360) % 360;
      editFloor(
        (f) =>
          patchItems(f, [target], {
            room: () => ({ rotation }),
            furniture: () => ({ rotation }),
            opening: () => ({ rotation }),
            wall: (w) => rotateWallTo(w, rotation),
          }),
        { history: true },
      );
    },

    flipSelection: (axis) => {
      const { selection } = get();
      if (!selection.length) return;
      const toggle = (item: { flipX?: boolean; flipY?: boolean }) => (axis === "x" ? { flipX: !item.flipX } : { flipY: !item.flipY });
      editFloor((f) => patchItems(f, selection, { room: toggle, furniture: toggle, opening: toggle }), { history: true });
    },

    setSelectionFill: (fill) => {
      const { selection } = get();
      if (!selection.length) return;
      editFloor((f) => patchItems(f, selection, { room: () => ({ fill }), furniture: () => ({ fill }) }), { history: true });
    },

    setSelectionName: (name) => {
      const target = focusItem(get().selection);
      const trimmed = name.trim().slice(0, 120);
      if (!target || !trimmed) return;
      editFloor(
        (f) =>
          patchItems(f, [target], {
            room: () => ({ name: trimmed }),
            furniture: () => ({ name: trimmed }),
            opening: () => ({ label: trimmed }),
          }),
        { history: true },
      );
    },

    setSelectionFeet: (field, feet) => {
      const target = focusItem(get().selection);
      if (!target || !(feet > 0)) return;
      const px = feet * PX_PER_FT;
      const floor = get().activeFloor();
      let next = floor;
      if (target.kind === "room" && field !== "length") {
        next = resizeRoomJoined(floor, target.id, field, px);
      } else if (target.kind === "furniture" && field !== "length") {
        next = resizeFurnitureBox(floor, target.id, field, px);
      } else if (target.kind === "opening" && (field === "width" || field === "length")) {
        const opening = floor.openings.find((o) => o.id === target.id);
        if (!opening) return;
        const width = Math.max(PX_PER_FT, px);
        const dw = width - opening.width;
        const rad = (opening.rotation * Math.PI) / 180;
        next = patchItems(floor, [target], {
          opening: (o) => ({ width, x: o.x - (dw / 2) * Math.cos(rad), y: o.y - (dw / 2) * Math.sin(rad) }),
        });
      } else if (target.kind === "wall" && field === "length") {
        next = resizeWallJoined(floor, target.id, px);
      }
      if (next !== floor) editFloor(() => next, { history: true });
    },

    orderSelection: (where) => {
      const target = focusItem(get().selection);
      if (!target) return;
      editFloor((f) => reorderItem(f, target, where), { history: true });
    },

    deleteSelection: () => {
      const { selection } = get();
      if (!selection.length) return;
      editFloor((f) => removeItems(f, selection), { history: true, selection: [] });
    },

    copySelection: () => {
      const { selection } = get();
      if (!selection.length) return;
      clipboard = collectItems(get().activeFloor(), selection);
      pasteSerial = 0;
    },

    pasteClipboard: () => {
      if (!clipboard.length) return;
      pasteSerial += 1;
      const shift = pasteSerial * PX_PER_FT;
      const pasted = pasteItems(get().activeFloor(), clipboard, shift);
      editFloor(() => pasted.floor, { history: true, selection: pasted.selection });
    },

    duplicateSelection: () => {
      get().copySelection();
      get().pasteClipboard();
    },

    cutSelection: () => {
      get().copySelection();
      if (clipboard.length) get().deleteSelection();
    },

    // ---- gesture-level updates ----

    updateRoom: (id, patch) =>
      editFloor((f) => ({ ...f, rooms: f.rooms.map((r) => (r.id === id ? { ...r, ...patch } : r)) })),
    updateWall: (id, patch) =>
      editFloor((f) => ({ ...f, walls: f.walls.map((w) => (w.id === id ? { ...w, ...patch } : w)) })),
    updateOpening: (id, patch) =>
      editFloor((f) => ({ ...f, openings: f.openings.map((o) => (o.id === id ? { ...o, ...patch } : o)) })),
    updateFurniture: (id, patch) =>
      editFloor((f) => ({ ...f, furniture: f.furniture.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),
  };
});
