"use client";

import { alignFloors } from "@/lib/plans/align";
import { applyDetection } from "@/lib/plans/spaces";
import { create } from "zustand";
import { DEFAULT_STAGE_POS, HISTORY_LIMIT, MIN_BOX_PX, PX_PER_FT } from "@/lib/constants";
import { newId } from "@/lib/id";
import { kindsOnFloors, suggestPoints } from "@/lib/electrical/wiring";
import { build3BhkFloor } from "@/lib/plans/plan3bhk";
import { applyTemplateToProject, createDefaultProject, getTemplate } from "@/lib/plans/templates";
import { placeCatalogAt as applyCatalogPlacement } from "@/lib/geometry/placement";
import { resizeFurnitureBox, resizeRoomJoined, resizeWallJoined } from "@/lib/geometry/joinedResize";
import { straightenFloor } from "@/lib/geometry/straighten";
import { snapToEdge } from "@/lib/geometry/placement";
import { nearestPlanPoint, snapDrawPoint } from "@/lib/geometry/snap";
import { alignItems, allItems, distributeItems, rotateItems, selectionBounds } from "@/lib/geometry/transform";
import { orthogonalWallEnd, rotateWallTo } from "@/lib/geometry/walls";
import { loadProject } from "@/lib/storage/persistence";
import { setGridUnit, snapPx } from "@/lib/units";
import {
  collectItems,
  entriesToFloor,
  pasteItems,
  removeItems,
  reorderItem,
  translateItems,
  type ClipboardEntry,
} from "./selectionOps";
import {
  CLEAN_SESSION,
  defaultRoomAt,
  editable,
  focusItem,
  lockedIds,
  patchItems,
  planPivot,
  sameItem,
  withFloor,
  floorNameForLevel,
  type Patchers,
} from "./helpers";
import type { HistoryEntry, PlannerState } from "./state";
import { MAX_ROOF_PITCH, MIN_ROOF_PITCH } from "@/lib/types";
import type {
  FloorPlan,
  MeasureLine,
  Project,
  Room,
  RoomSide,
  Selection,
  Wall,
} from "@/lib/types";

export { nearestWallPoint, orthogonalWallEnd } from "@/lib/geometry/walls";
export { floorNameForLevel } from "./helpers";

/** Room, door, window and measure are single-shot: after one item the tool returns to select so it can be edited.
 * Wall stays armed for continuous drawing; Esc or the Select tool ends it. */

/** A click that ends a wall or measure drag must not also start the next one. */
let suppressDrawClick = false;

let clipboard: ClipboardEntry[] = [];
let pasteSerial = 0;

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
    ...(entry.northAngle !== undefined ? { northAngle: entry.northAngle } : {}),
    floors: entry.floors,
    activeFloorId: entry.floors.some((f) => f.id === entry.activeFloorId) ? entry.activeFloorId : entry.floors[0].id,
  });

  const snapshot = (project: Project, withNorth = false): HistoryEntry => ({
    floors: project.floors,
    activeFloorId: project.activeFloorId,
    ...(withNorth ? { northAngle: project.northAngle } : {}),
  });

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
        historyFuture: [snapshot(project, prev.northAngle !== undefined), ...historyFuture],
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
        historyPast: [...historyPast, snapshot(project, next.northAngle !== undefined)],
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
      get().pushHistory();
      set((s) => ({ project: withFloor(s.project, id, (f) => ({ ...f, name: trimmed })) }));
    },

    applyTemplate: (templateId) => {
      if (!getTemplate(templateId)) return;
      get().pushHistory();
      set((st) => ({ project: applyTemplateToProject(st.project, templateId), selection: [], wallDraft: null, measureDraft: null }));
      get().requestFitToPlan();
    },

    load3Bhk: () => {
      editFloor((f) => build3BhkFloor(f), { history: true, selection: [] });
      set({ tool: "select", pendingFootprint: null, placementCatalogId: null });
      get().requestFitToPlan();
    },

    straightenAll: () => editFloor(straightenFloor, { history: true }),

    alignFloors: () => {
      const floors = get().project.floors;
      const ref = [...floors].sort((a, b) => a.level - b.level)[0];
      if (!ref) return 0;
      const res = alignFloors(floors, ref.id);
      if (res.moved) {
        get().pushHistory();
        set((s) => ({ project: { ...s.project, floors: res.floors }, selection: [] }));
      }
      return res.moved;
    },

    detectRooms: () => {
      const results = get().project.floors.map((f) => applyDetection(f));
      const added = results.reduce((n, r) => n + r.added, 0);
      const retyped = results.reduce((n, r) => n + r.retyped, 0);
      if (added || retyped) {
        get().pushHistory();
        set((s) => ({ project: { ...s.project, floors: results.map((r) => r.floor) }, selection: [] }));
      }
      return { added, retyped };
    },

    addWiringPoints: () => {
      const { project } = get();
      const activeId = project.activeFloorId;
      // One DB and one inverter serve the whole home, so another floor having them counts.
      const added = suggestPoints(get().activeFloor(), kindsOnFloors(project.floors.filter((f) => f.id !== activeId)));
      if (added.length) {
        editFloor((f) => ({ ...f, furniture: [...f.furniture, ...added] }), { history: true, selection: [] });
        // New points on a hidden layer would look like nothing happened.
        if (!get().project.layers.wiring) set((s) => ({ project: { ...s.project, layers: { ...s.project.layers, wiring: true } } }));
      }
      return added.length;
    },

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
        tool: "select",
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
      const { project } = get();
      const p = snapDrawPoint(x, y, get().activeFloor(), { grid: project.snapToGrid, objects: project.snapToObjects });
      set({ wallDraft: { x1: p.x, y1: p.y } });
    },

    consumeDrawClick: () => {
      const was = suppressDrawClick;
      suppressDrawClick = false;
      return was;
    },

    armMeasure: (x, y) => {
      const { project } = get();
      const p = snapDrawPoint(x, y, get().activeFloor(), { grid: project.snapToGrid, objects: project.snapToObjects });
      set({ measureDraft: { x1: p.x, y1: p.y } });
    },

    measureEnd: (x, y, ortho = false) => {
      const { project, measureDraft } = get();
      let end = snapDrawPoint(x, y, get().activeFloor(), { grid: project.snapToGrid, objects: project.snapToObjects });
      if (ortho && measureDraft) {
        if (Math.abs(end.x - measureDraft.x1) >= Math.abs(end.y - measureDraft.y1)) end = { x: end.x, y: measureDraft.y1 };
        else end = { x: measureDraft.x1, y: end.y };
      }
      return end;
    },

    finishMeasure: (x, y, fromDrag = false, ortho = false) => {
      const { measureDraft } = get();
      if (!measureDraft) return false;
      const end = get().measureEnd(x, y, ortho);
      if (Math.hypot(end.x - measureDraft.x1, end.y - measureDraft.y1) < PX_PER_FT / 4) return false;
      const line: MeasureLine = { id: newId(), x1: measureDraft.x1, y1: measureDraft.y1, x2: end.x, y2: end.y };
      if (fromDrag) suppressDrawClick = true;
      editFloor((f) => ({ ...f, measures: [...f.measures, line] }), { history: true, selection: [{ kind: "measure", id: line.id }] });
      // one measurement per use, so the line can be selected and adjusted right away
      set({ measureDraft: null, tool: "select" });
      return true;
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
      end = project.snapToObjects ? (nearestPlanPoint(end.x, end.y, get().activeFloor(), 20) ?? end) : end;
      if (Math.hypot(end.x - wallDraft.x1, end.y - wallDraft.y1) < PX_PER_FT / 2) return false;
      const wall: Wall = { id: newId(), x1: wallDraft.x1, y1: wallDraft.y1, x2: end.x, y2: end.y, thickness: 12 };
      if (fromDrag) suppressDrawClick = true;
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
          set({ tool: "select" });
          return;
        }
        case "door":
        case "window":
          get().placeCatalogAt(x, y, tool === "door" ? "door-single" : "win-standard");
          return;
        case "wall": {
          if (suppressDrawClick) {
            suppressDrawClick = false;
            return;
          }
          if (!wallDraft) get().armWall(sx, sy);
          else get().finishWall(sx, sy);
          return;
        }
        case "measure": {
          if (suppressDrawClick) {
            suppressDrawClick = false;
            return;
          }
          if (!measureDraft) get().armMeasure(sx, sy);
          else get().finishMeasure(sx, sy);
          return;
        }
      }
    },

    // ---- selection ----

    select: (selection) => set({ selection: selection ? [selection] : [] }),

    selectAll: () => set((s) => ({ selection: allItems(get().activeFloor()), tool: s.tool === "pan" ? "pan" : "select" })),

    selectMany: (items) => set({ selection: items }),

    toggleSelect: (item) =>
      set((s) =>
        s.selection.some((entry) => sameItem(entry, item))
          ? { selection: s.selection.filter((entry) => !sameItem(entry, item)) }
          : { selection: [...s.selection, item] },
      ),

    // ---- editing the selection ----

    moveSelection: (dx, dy) => {
      const selection = editable(get().activeFloor(), get().selection);
      if (!selection.length || (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5)) return;
      editFloor((f) => translateItems(f, selection, dx, dy), { history: true });
    },

    nudgeSelection: (dxPx, dyPx, resize, newStep = true) => {
      const selection = editable(get().activeFloor(), get().selection);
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
      const selection = editable(get().activeFloor(), get().selection);
      if (!selection.length) return;
      editFloor((f) => rotateItems(f, selection, degrees), { history: true });
    },

    alignSelection: (mode) => {
      const selection = editable(get().activeFloor(), get().selection);
      if (selection.length < 2) return;
      editFloor((f) => alignItems(f, selection, mode), { history: true });
    },

    distributeSelection: (axis) => {
      const selection = editable(get().activeFloor(), get().selection);
      if (selection.length < 3) return;
      editFloor((f) => distributeItems(f, selection, axis), { history: true });
    },

    toggleLockSelection: () => {
      const { selection } = get();
      if (!selection.length) return;
      const floor = get().activeFloor();
      const locked = lockedIds(floor);
      const lock = !selection.some((item) => locked.has(item.id));
      const mark = () => ({ locked: lock });
      editFloor((f) => patchItems(f, selection, { room: mark, wall: mark, opening: mark, furniture: mark }), { history: true });
    },

    setRoof: (patch) =>
      set((s) => ({ project: { ...s.project, roof: { ...s.project.roof, ...patch, floors: patch.floors ?? s.project.roof.floors, materials: patch.materials ?? s.project.roof.materials, pitch: Math.min(MAX_ROOF_PITCH, Math.max(MIN_ROOF_PITCH, patch.pitch ?? s.project.roof.pitch)) } } })),

    toggleLayer: (layer) =>
      set((s) => ({ project: { ...s.project, layers: { ...s.project.layers, [layer]: !s.project.layers[layer] } } })),

    settleOpening: (id) => {
      const { project } = get();
      if (!project.snapToObjects) return;
      const opening = get().activeFloor().openings.find((o) => o.id === id);
      if (!opening) return;
      const hit = snapToEdge(opening.x + opening.width / 2, opening.y, get().activeFloor());
      if (!hit.snapped) return;
      get().updateOpening(id, { x: hit.x - opening.width / 2, y: hit.y, rotation: hit.rotation });
    },

    rotatePlan: (degrees) => {
      if (!degrees) return;
      const s = get();
      s.pushHistory();
      // pushHistory stored a plain snapshot; replace it with one that also remembers the compass
      set((st) => ({
        historyPast: [...st.historyPast.slice(0, -1), snapshot(st.project, true)],
        project: {
          ...st.project,
          northAngle: (((st.project.northAngle + degrees) % 360) + 360) % 360,
          floors: st.project.floors.map((f) => rotateItems(f, allItems(f), degrees, planPivot(st.project))),
        },
      }));
      get().requestFitToPlan();
    },

    alignNorthUp: () => get().rotatePlan(-get().project.northAngle),

    setSelectionRotation: (degrees) => {
      const target = focusItem(editable(get().activeFloor(), get().selection));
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
      const selection = editable(get().activeFloor(), get().selection);
      if (!selection.length) return;
      const toggle = (item: { flipX?: boolean; flipY?: boolean }) => (axis === "x" ? { flipX: !item.flipX } : { flipY: !item.flipY });
      editFloor((f) => patchItems(f, selection, { room: toggle, furniture: toggle, opening: toggle }), { history: true });
    },

    toggleRoomSide: (side) => {
      const selection = editable(get().activeFloor(), get().selection).filter((s) => s.kind === "room");
      if (!selection.length) return;
      const toggle = (room: { openSides?: RoomSide[] }) => {
        const has = room.openSides?.includes(side);
        const next = has ? (room.openSides ?? []).filter((s) => s !== side) : [...(room.openSides ?? []), side];
        return { openSides: next.length ? next : undefined };
      };
      editFloor((f) => patchItems(f, selection, { room: toggle }), { history: true });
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
      const target = focusItem(editable(get().activeFloor(), get().selection));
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
      const selection = editable(get().activeFloor(), get().selection);
      if (!selection.length) return;
      editFloor((f) => removeItems(f, selection), { history: true, selection: get().selection.filter((s) => !selection.includes(s)) });
    },

    copySelection: () => {
      const { selection } = get();
      if (!selection.length) return;
      clipboard = collectItems(get().activeFloor(), selection);
      pasteSerial = 0;
    },

    pasteClipboard: (at) => {
      if (!clipboard.length) return;
      let dx: number;
      let dy: number;
      const preview = entriesToFloor(clipboard);
      const bounds = at ? selectionBounds(preview, allItems(preview)) : null;
      if (at && bounds) {
        const snap = get().project.snapToGrid;
        dx = snapPx(at.x - (bounds.x + bounds.width / 2), snap);
        dy = snapPx(at.y - (bounds.y + bounds.height / 2), snap);
      } else {
        pasteSerial += 1;
        dx = dy = pasteSerial * PX_PER_FT;
      }
      const pasted = pasteItems(get().activeFloor(), clipboard, dx, dy);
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
    updateMeasure: (id, patch) =>
      editFloor((f) => ({ ...f, measures: f.measures.map((m) => (m.id === id ? { ...m, ...patch } : m)) })),
    updateFurniture: (id, patch) =>
      editFloor((f) => ({ ...f, furniture: f.furniture.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),
  };
});

// The snap grid follows the unit (1 ft or 0.5 m); keep the unit helpers in step with the project.
setGridUnit(usePlannerStore.getState().project.unit);
usePlannerStore.subscribe((state, prev) => {
  if (state.project.unit !== prev.project.unit) setGridUnit(state.project.unit);
});
