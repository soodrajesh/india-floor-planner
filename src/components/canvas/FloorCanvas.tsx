"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Stage, Layer, Line, Rect, Text, Group, Circle, Arc } from "react-konva";
import type Konva from "konva";
import { ArchitecturalRoom } from "@/components/canvas/ArchitecturalRoom";
import { OpeningGraphic } from "@/components/canvas/OpeningGraphic";
import { RotateKnob } from "@/components/canvas/RotateKnob";
import { GrowHandles } from "@/components/canvas/GrowHandles";
import { usePlannerStore } from "@/lib/store";
import { DND_MIME, parseDragPayload } from "@/lib/objectCatalog";
import { GRID_FT, PX_PER_FT, ROOM_PRESETS } from "@/lib/constants";
import { FurnitureGraphic } from "@/components/canvas/FurnitureGraphic";
import { computeFitView } from "@/lib/fitView";
import { ftToDisplay, lengthBetween, parseLengthToFt, pxToFt, snapPx } from "@/lib/units";
import { resizeFromHandle, type HandleId } from "@/lib/resizeHandle";
import { orthogonalWallEnd, nearestWallPoint } from "@/lib/store";
import type { SelectableKind } from "@/lib/types";

function boxesOverlap(ax: number, ay: number, aw: number, ah: number, bx: number, by: number, bw: number, bh: number) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function pointInBox(px: number, py: number, x: number, y: number, w: number, h: number) {
  return px >= x && px <= x + w && py >= y && py <= y + h;
}

function segmentsCross(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number) {
  const den = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
  if (Math.abs(den) < 1e-6) return false;
  const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / den;
  const u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}

function segmentHitsBox(x1: number, y1: number, x2: number, y2: number, x: number, y: number, w: number, h: number) {
  if (pointInBox(x1, y1, x, y, w, h) || pointInBox(x2, y2, x, y, w, h)) return true;
  return (
    segmentsCross(x1, y1, x2, y2, x, y, x + w, y) ||
    segmentsCross(x1, y1, x2, y2, x + w, y, x + w, y + h) ||
    segmentsCross(x1, y1, x2, y2, x + w, y + h, x, y + h) ||
    segmentsCross(x1, y1, x2, y2, x, y + h, x, y)
  );
}

const STAGE_W = 1200;
const STAGE_H = 800;

export function FloorCanvas({
  architectural = false,
  footprintMime,
}: {
  architectural?: boolean;
  footprintMime?: string;
} = {}) {
  const stageRef = useRef<Konva.Stage>(null);
  const {
    project,
    tool,
    selection,
    wallDraft,
    measureDraft,
    stageScale,
    stagePos,
    activeFloor,
    select,
    selectMany,
    toggleSelect,
    moveSelection,
    canvasClick,
    updateRoom,
    updateWall,
    updateOpening,
    updateFurniture,
    setStageView,
    pushHistory,
    placeCatalogAt,
    placeFootprint,
    fitPlanNonce,
  } = usePlannerStore();

  const floor = activeFloor();
  const isEmpty = floor.rooms.length === 0;
  const [size, setSize] = useState({ w: STAGE_W, h: STAGE_H });
  const [dropActive, setDropActive] = useState(false);
  const panning = useRef<{ x: number; y: number; sx: number; sy: number } | null>(null);
  const didPan = useRef(false);
  const spacePan = useRef(false);
  const groupDrag = useRef(false);
  const marqueeRef = useRef<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const grabRef = useRef<{
    clientX: number;
    clientY: number;
    sx: number;
    sy: number;
    worldX: number;
    worldY: number;
    mode: "pending" | "marquee" | "pan";
  } | null>(null);
  const grabTimer = useRef<number | null>(null);
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const isSelected = (kind: SelectableKind, id: string) => selection.some((item) => item.kind === kind && item.id === id);
  const solo = selection.length === 1;
  const resizeRef = useRef<{ kind: "room" | "furniture" | "opening"; id: string; handle: HandleId } | null>(null);
  const wallLineRef = useRef<Konva.Line>(null);
  const wallLabelRef = useRef<Konva.Text>(null);
  const wallChipRef = useRef<Konva.Rect>(null);
  const wallCleanup = useRef<(() => void) | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [dimEdit, setDimEdit] = useState<{
    x: number;
    y: number;
    value: string;
    commit: (feet: number) => void;
    done?: boolean;
  } | null>(null);
  const dimEditRef = useRef(dimEdit);
  dimEditRef.current = dimEdit;

  useEffect(() => {
    const onResize = () => {
      const el = document.getElementById("canvas-host");
      if (el) setSize({ w: el.clientWidth, h: el.clientHeight });
    };
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    const el = document.getElementById("canvas-host");
    if (!el) return;
    const onWheel = (evt: WheelEvent) => {
      evt.preventDefault();
      const rect = el.getBoundingClientRect();
      const px = evt.clientX - rect.left;
      const py = evt.clientY - rect.top;
      const view = usePlannerStore.getState();
      const unit = evt.deltaMode === 1 ? 16 : evt.deltaMode === 2 ? rect.height : 1;
      const dx = evt.deltaX * unit;
      const dy = evt.deltaY * unit;
      // A trackpad pinch sets ctrlKey. A two-finger swipe does not, so it slides the page.
      if (evt.ctrlKey) {
        const next = Math.min(3, Math.max(0.2, view.stageScale * Math.exp(-dy * 0.002)));
        const worldX = (px - view.stagePos.x) / view.stageScale;
        const worldY = (py - view.stagePos.y) / view.stageScale;
        view.setStageView(next, { x: px - worldX * next, y: py - worldY * next });
        return;
      }
      view.setStageView(view.stageScale, { x: view.stagePos.x - dx, y: view.stagePos.y - dy });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.code !== "Space") return;
      const typing = (event.target as HTMLElement).tagName === "INPUT" || (event.target as HTMLElement).tagName === "TEXTAREA";
      if (typing) return;
      spacePan.current = true;
      event.preventDefault();
    };
    const up = (event: KeyboardEvent) => {
      if (event.code === "Space") spacePan.current = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  useEffect(() => {
    if (fitPlanNonce === 0) return;
    const floorNow = usePlannerStore.getState().activeFloor();
    if (!floorNow.rooms.length && !floorNow.furniture.length) return;
    const el = document.getElementById("canvas-host");
    if (!el) return;
    const { scale, x, y } = computeFitView(floorNow, el.clientWidth, el.clientHeight);
    setStageView(scale, { x, y });
  }, [fitPlanNonce, setStageView]);

  const pointerToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const el = document.getElementById("canvas-host");
      if (!el) return { x: 0, y: 0 };
      const rect = el.getBoundingClientRect();
      const ptrX = clientX - rect.left;
      const ptrY = clientY - rect.top;
      return {
        x: (ptrX - stagePos.x) / stageScale,
        y: (ptrY - stagePos.y) / stageScale,
      };
    },
    [stagePos, stageScale],
  );

  const hideWallPreview = () => {
    wallLineRef.current?.visible(false);
    wallLabelRef.current?.visible(false);
    wallChipRef.current?.visible(false);
    wallLineRef.current?.getLayer()?.batchDraw();
  };

  const paintWallPreview = (clientX: number, clientY: number) => {
    const draft = usePlannerStore.getState().wallDraft;
    if (!draft) return;
    const world = pointerToWorld(clientX, clientY);
    const end = orthogonalWallEnd(draft.x1, draft.y1, world.x, world.y, usePlannerStore.getState().project.snapToGrid);
    const label = lengthBetween(draft.x1, draft.y1, end.x, end.y, usePlannerStore.getState().project.unit);
    const horizontal = Math.abs(end.x - draft.x1) >= Math.abs(end.y - draft.y1);
    const textX = horizontal ? (draft.x1 + end.x) / 2 - 20 : (draft.x1 + end.x) / 2 + 12;
    const textY = horizontal ? (draft.y1 + end.y) / 2 - 24 : (draft.y1 + end.y) / 2 - 8;
    const chipW = Math.max(42, label.length * 7.4 + 10);
    wallLineRef.current?.points([draft.x1, draft.y1, end.x, end.y]);
    wallLineRef.current?.visible(true);
    wallChipRef.current?.position({ x: textX - 5, y: textY - 3 });
    wallChipRef.current?.size({ width: chipW, height: 18 });
    wallChipRef.current?.visible(true);
    wallLabelRef.current?.position({ x: textX, y: textY });
    wallLabelRef.current?.text(label);
    wallLabelRef.current?.visible(true);
    wallLineRef.current?.getLayer()?.batchDraw();
  };

  const beginWallGesture = (clientX: number, clientY: number) => {
    wallCleanup.current?.();
    const state = usePlannerStore.getState();
    const secondClick = Boolean(state.wallDraft);
    if (!secondClick) {
      const world = pointerToWorld(clientX, clientY);
      state.armWall(world.x, world.y);
    }
    let dragging = false;
    const move = (ev: MouseEvent) => {
      if (Math.hypot(ev.clientX - clientX, ev.clientY - clientY) > 6) dragging = true;
      paintWallPreview(ev.clientX, ev.clientY);
    };
    const up = (ev: MouseEvent) => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      wallCleanup.current = null;
      if (dragging || secondClick) {
        const world = pointerToWorld(ev.clientX, ev.clientY);
        usePlannerStore.getState().finishWall(world.x, world.y, true);
      }
      hideWallPreview();
    };
    wallCleanup.current = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  };

  useEffect(() => () => wallCleanup.current?.(), []);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [menu]);

  const onStageClick = (e: Konva.KonvaEventObject<MouseEvent>) => {
    if (didPan.current) {
      didPan.current = false;
      return;
    }
    if (e.target === e.target.getStage()) {
      const stage = stageRef.current;
      if (!stage) return;
      const ptr = stage.getPointerPosition();
      if (!ptr) return;
      const x = (ptr.x - stagePos.x) / stageScale;
      const y = (ptr.y - stagePos.y) / stageScale;
      const state = usePlannerStore.getState();
      if (state.pendingFootprint) {
        state.placeFootprint(
          state.pendingFootprint.widthFt,
          state.pendingFootprint.heightFt,
          x,
          y,
          state.pendingFootprint.shape,
        );
        return;
      }
      if (tool === "select" || tool === "pan") {
        if (!state.placementCatalogId) select(null);
      }
      if (tool !== "select" && tool !== "pan") {
        canvasClick(x, y);
        return;
      }
      if (state.placementCatalogId) {
        placeCatalogAt(x, y);
      }
    }
  };

  const onCanvasDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    if (!dropActive) setDropActive(true);
  };

  const onCanvasDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDropActive(false);
    const { x, y } = pointerToWorld(e.clientX, e.clientY);
    const raw =
      e.dataTransfer.getData("text/plain") ||
      (footprintMime ? e.dataTransfer.getData(footprintMime) : "") ||
      e.dataTransfer.getData(DND_MIME);
    if (!raw) return;
    try {
      const data = JSON.parse(raw) as {
        kind?: string;
        catalogId?: string;
        widthFt?: number;
        heightFt?: number;
        shape?: "rect" | "l";
      };
      if (data.kind === "footprint" && data.widthFt && data.heightFt) {
        placeFootprint(data.widthFt, data.heightFt, x, y, data.shape ?? "rect");
        return;
      }
      if (data.catalogId) {
        placeCatalogAt(x, y, data.catalogId);
      }
    } catch {
      const payload = parseDragPayload(raw);
      if (payload) placeCatalogAt(x, y, payload.catalogId);
    }
  };

  const gridLines: React.ReactNode[] = [];
  if (project.showGrid && size.w > 0 && stageScale > 0) {
    const gridPx = GRID_FT * PX_PER_FT;
    let step = gridPx;
    while (step * stageScale < 8) step *= 2;
    const left = -stagePos.x / stageScale;
    const top = -stagePos.y / stageScale;
    const right = (size.w - stagePos.x) / stageScale;
    const bottom = (size.h - stagePos.y) / stageScale;
    const x0 = Math.floor(left / step) * step;
    const y0 = Math.floor(top / step) * step;
    const x1 = Math.ceil(right / step) * step;
    const y1 = Math.ceil(bottom / step) * step;
    const major = step * 5;
    for (let x = x0, n = 0; x <= x1 + 0.5 && n < 500; x += step, n++) {
      const onMajor = Math.abs(x / major - Math.round(x / major)) < 0.01;
      gridLines.push(
        <Line
          key={`v-${Math.round(x)}`}
          points={[x, y0, x, y1]}
          stroke={onMajor ? "#c5ced8" : "#dde3ea"}
          strokeWidth={1}
          strokeScaleEnabled={false}
          listening={false}
        />,
      );
    }
    for (let y = y0, n = 0; y <= y1 + 0.5 && n < 500; y += step, n++) {
      const onMajor = Math.abs(y / major - Math.round(y / major)) < 0.01;
      gridLines.push(
        <Line
          key={`h-${Math.round(y)}`}
          points={[x0, y, x1, y]}
          stroke={onMajor ? "#c5ced8" : "#dde3ea"}
          strokeWidth={1}
          strokeScaleEnabled={false}
          listening={false}
        />,
      );
    }
  }

  const roomColor = (type: string) =>
    ROOM_PRESETS.find((p) => p.type === type)?.color ?? "#f8fafc";

  const pick = (kind: SelectableKind, id: string, shift: boolean) => {
    if (shift) toggleSelect({ kind, id });
    else select({ kind, id });
  };

  const dragGroup = (kind: SelectableKind, id: string, nextX: number, nextY: number, originX: number, originY: number) => {
    const state = usePlannerStore.getState();
    if (!state.selection.some((item) => item.kind === kind && item.id === id)) state.select({ kind, id });
    const snap = state.project.snapToGrid;
    state.moveSelection(snapPx(nextX - originX, snap), snapPx(nextY - originY, snap));
  };

  const onRoomDragEnd = (id: string, x: number, y: number, originX: number, originY: number) => {
    dragGroup("room", id, x, y, originX, originY);
  };

  const beginResize = (kind: "room" | "furniture" | "opening", id: string, handle: HandleId) => {
    usePlannerStore.getState().pushHistory();
    resizeRef.current = { kind, id, handle };
  };

  const applyResize = (pointer: { x: number; y: number }, shift: boolean, snap: boolean) => {
    const session = resizeRef.current;
    if (!session) return;
    const state = usePlannerStore.getState();
    const floor = state.activeFloor();
    const finish = (box: { x: number; y: number; width: number; height: number; rotation: number }) => {
      const next = resizeFromHandle(box, session.handle, pointer, shift);
      const x = snap ? snapPx(next.x, true) : next.x;
      const y = snap ? snapPx(next.y, true) : next.y;
      const width = snap ? Math.max(12, snapPx(next.width, true)) : next.width;
      const height = snap ? Math.max(12, snapPx(next.height, true)) : next.height;
      return { x, y, width, height };
    };
    if (session.kind === "room") {
      const room = floor.rooms.find((r) => r.id === session.id);
      if (!room) return;
      state.updateRoom(room.id, finish(room));
    } else if (session.kind === "furniture") {
      const item = floor.furniture.find((f) => f.id === session.id);
      if (!item) return;
      state.updateFurniture(item.id, finish(item));
    } else {
      const opening = floor.openings.find((o) => o.id === session.id);
      if (!opening) return;
      const next = finish({ x: opening.x, y: opening.y - 8, width: opening.width, height: 16, rotation: opening.rotation });
      state.updateOpening(opening.id, { x: next.x, width: next.width });
    }
  };

  const zoomBy = (factor: number) => {
    const el = document.getElementById("canvas-host");
    const view = usePlannerStore.getState();
    const cx = (el?.clientWidth ?? size.w) / 2;
    const cy = (el?.clientHeight ?? size.h) / 2;
    const next = Math.min(3, Math.max(0.2, view.stageScale * factor));
    const worldX = (cx - view.stagePos.x) / view.stageScale;
    const worldY = (cy - view.stagePos.y) / view.stageScale;
    view.setStageView(next, { x: cx - worldX * next, y: cy - worldY * next });
  };

  const onRoomTransformEnd = (id: string, node: Konva.Rect) => {
    pushHistory();
    const sx = node.scaleX();
    const sy = node.scaleY();
    node.scaleX(1);
    node.scaleY(1);
    updateRoom(id, {
      x: node.x(),
      y: node.y(),
      width: Math.max(PX_PER_FT, node.width() * sx),
      height: Math.max(PX_PER_FT, node.height() * sy),
      rotation: node.rotation(),
    });
  };

  const openDim = (point: { x: number; y: number }, value: string, commit: (feet: number) => void) => {
    setDimEdit({ x: point.x - 24, y: point.y - 14, value, commit });
  };

  const commitDimEdit = (raw: string) => {
    const edit = dimEditRef.current;
    if (!edit || edit.done) return;
    edit.done = true;
    const feet = parseLengthToFt(raw, usePlannerStore.getState().project.unit);
    if (feet) edit.commit(feet);
    setDimEdit(null);
  };

  const openMenu = (evt: MouseEvent, selectFirst?: () => void) => {
    evt.preventDefault();
    selectFirst?.();
    setMenu({ x: evt.clientX, y: evt.clientY });
  };

  return (
    <div className={`relative h-full w-full overflow-hidden ${architectural ? "bg-[#f4f6f8]" : "rounded-xl border border-slate-200 bg-slate-50 shadow-inner"}`}>
      <div
        id="canvas-host"
        className={`h-full min-h-[480px] w-full ${dropActive ? "ring-2 ring-inset ring-orange-400" : ""}`}
        onDragEnter={(e) => onCanvasDragOver(e)}
        onDragOver={onCanvasDragOver}
        onDragLeave={() => setDropActive(false)}
        onDrop={onCanvasDrop}
        onContextMenu={(e) => e.preventDefault()}
      >
        <Stage
          ref={stageRef}
          width={size.w}
          height={size.h}
          scaleX={stageScale}
          scaleY={stageScale}
          x={stagePos.x}
          y={stagePos.y}
          draggable={false}
          onMouseDown={(e) => {
            if (tool === "wall") {
              if (e.target !== e.target.getStage()) {
                if (usePlannerStore.getState().wallDraft) {
                  usePlannerStore.setState({ wallDraft: null });
                  hideWallPreview();
                }
                return;
              }
              beginWallGesture(e.evt.clientX, e.evt.clientY);
              return;
            }
            if (tool !== "select" && tool !== "pan") return;
            if (e.evt.button !== 0 && e.evt.button !== 1) return;
            const state = usePlannerStore.getState();
            if (state.pendingFootprint || state.placementCatalogId) return;
            const pan = tool === "pan" || e.evt.button === 1 || spacePan.current;
            if (!pan && tool === "select" && e.evt.button === 0 && e.target === e.target.getStage()) {
              const stage = e.target.getStage();
              const ptr = stage?.getPointerPosition();
              if (!stage || !ptr) return;
              const x = (ptr.x - stage.x()) / stage.scaleX();
              const y = (ptr.y - stage.y()) / stage.scaleY();
              grabRef.current = {
                clientX: e.evt.clientX,
                clientY: e.evt.clientY,
                sx: stagePos.x,
                sy: stagePos.y,
                worldX: x,
                worldY: y,
                mode: "pending",
              };
              if (grabTimer.current) window.clearTimeout(grabTimer.current);
              grabTimer.current = window.setTimeout(() => {
                const grab = grabRef.current;
                if (!grab || grab.mode !== "pending") return;
                grab.mode = "pan";
                panning.current = { x: grab.clientX, y: grab.clientY, sx: grab.sx, sy: grab.sy };
                stageRef.current?.container().style.setProperty("cursor", "grab");
              }, 180);
              return;
            }
            if (e.target !== e.target.getStage() && e.evt.button !== 1 && !spacePan.current) return;
            panning.current = { x: e.evt.clientX, y: e.evt.clientY, sx: stagePos.x, sy: stagePos.y };
          }}
          onMouseMove={(e) => {
            const grab = grabRef.current;
            if (grab?.mode === "pending") {
              const dist = Math.hypot(e.evt.clientX - grab.clientX, e.evt.clientY - grab.clientY);
              if (dist > 6) {
                if (grabTimer.current) window.clearTimeout(grabTimer.current);
                grab.mode = "marquee";
                marqueeRef.current = { x1: grab.worldX, y1: grab.worldY, x2: grab.worldX, y2: grab.worldY };
                setMarquee({ x: grab.worldX, y: grab.worldY, w: 0, h: 0 });
              }
            }
            if (marqueeRef.current) {
              const stage = e.target.getStage();
              const ptr = stage?.getPointerPosition();
              if (!stage || !ptr) return;
              const x = (ptr.x - stage.x()) / stage.scaleX();
              const y = (ptr.y - stage.y()) / stage.scaleY();
              marqueeRef.current.x2 = x;
              marqueeRef.current.y2 = y;
              const box = marqueeRef.current;
              setMarquee({
                x: Math.min(box.x1, x),
                y: Math.min(box.y1, y),
                w: Math.abs(x - box.x1),
                h: Math.abs(y - box.y1),
              });
              return;
            }
            if (resizeRef.current) {
              const stage = e.target.getStage();
              const ptr = stage?.getPointerPosition();
              if (!stage || !ptr) return;
              applyResize(
                { x: (ptr.x - stage.x()) / stage.scaleX(), y: (ptr.y - stage.y()) / stage.scaleY() },
                e.evt.shiftKey,
                false,
              );
              return;
            }
            if (tool === "wall") return;
            if (!panning.current) return;
            const dx = e.evt.clientX - panning.current.x;
            const dy = e.evt.clientY - panning.current.y;
            if (Math.hypot(dx, dy) > 3) didPan.current = true;
            setStageView(stageScale, { x: panning.current.sx + dx, y: panning.current.sy + dy });
          }}
          onMouseUp={(e) => {
            if (resizeRef.current) {
              const stage = stageRef.current;
              const ptr = stage?.getPointerPosition();
              if (stage && ptr && project.snapToGrid) {
                applyResize(
                  { x: (ptr.x - stage.x()) / stage.scaleX(), y: (ptr.y - stage.y()) / stage.scaleY() },
                  false,
                  true,
                );
              }
              resizeRef.current = null;
            }
            const box = marqueeRef.current;
            if (box) {
              marqueeRef.current = null;
              setMarquee(null);
              const width = Math.abs(box.x2 - box.x1);
              const height = Math.abs(box.y2 - box.y1);
              if (width < 4 && height < 4) {
                select(null);
              } else {
                didPan.current = true;
                const x = Math.min(box.x1, box.x2);
                const y = Math.min(box.y1, box.y2);
                const plan = usePlannerStore.getState().activeFloor();
                const hits: { kind: SelectableKind; id: string }[] = [];
                for (const room of plan.rooms) {
                  if (boxesOverlap(x, y, width, height, room.x, room.y, room.width, room.height)) hits.push({ kind: "room", id: room.id });
                }
                for (const item of plan.furniture) {
                  if (boxesOverlap(x, y, width, height, item.x, item.y, item.width, item.height)) hits.push({ kind: "furniture", id: item.id });
                }
                for (const opening of plan.openings) {
                  if (boxesOverlap(x, y, width, height, opening.x, opening.y - 10, opening.width, 20)) hits.push({ kind: "opening", id: opening.id });
                }
                for (const wall of plan.walls) {
                  if (segmentHitsBox(wall.x1, wall.y1, wall.x2, wall.y2, x, y, width, height)) hits.push({ kind: "wall", id: wall.id });
                }
                for (const line of plan.measures) {
                  if (segmentHitsBox(line.x1, line.y1, line.x2, line.y2, x, y, width, height)) hits.push({ kind: "measure", id: line.id });
                }
                selectMany(hits);
              }
            }
            if (grabTimer.current) window.clearTimeout(grabTimer.current);
            grabRef.current = null;
            if (stageRef.current?.container().style.cursor === "grab") stageRef.current.container().style.cursor = "";
            panning.current = null;
          }}
          onClick={onStageClick}
          onTap={onStageClick as unknown as (e: Konva.KonvaEventObject<TouchEvent>) => void}
          onContextMenu={(e) => {
            e.evt.preventDefault();
            if (e.target === e.target.getStage()) setMenu({ x: e.evt.clientX, y: e.evt.clientY });
          }}
        >
          <Layer listening={false}>{gridLines}</Layer>

          <Layer>
            {floor.rooms.map((room) => {
              const selected = isSelected("room", room.id);
              if (architectural) {
                return (
                  <ArchitecturalRoom
                    key={room.id}
                    room={room}
                    selected={selected}
                    handles={selected && solo}
                    unit={project.unit}
                    draggable={tool === "select"}
                    onSelect={(shift) => {
                      if (groupDrag.current) {
                        groupDrag.current = false;
                        return;
                      }
                      pick("room", room.id, shift);
                    }}
                    onDragStart={() => {
                      groupDrag.current = true;
                    }}
                    onDragEnd={(x, y) => onRoomDragEnd(room.id, x, y, room.x, room.y)}
                    onRotate={(degrees) => {
                      pushHistory();
                      updateRoom(room.id, { rotation: degrees });
                    }}
                    onResizeStart={(handle) => beginResize("room", room.id, handle)}
                    onEditDimension={(field, point) => {
                      select({ kind: "room", id: room.id });
                      const sizeFt = field === "width" ? room.width : room.height;
                      openDim(point, ftToDisplay(pxToFt(sizeFt), project.unit), (feet) => {
                        usePlannerStore.getState().select({ kind: "room", id: room.id });
                        usePlannerStore.getState().setSelectionFeet(field, feet);
                      });
                    }}
                    onContextMenu={(evt) => openMenu(evt, () => select({ kind: "room", id: room.id }))}
                  />
                );
              }
              return (
                <Group key={room.id}>
                  <Rect
                    name={`room-${room.id}`}
                    id={`room-${room.id}`}
                    x={room.x}
                    y={room.y}
                    width={room.width}
                    height={room.height}
                    rotation={room.rotation}
                    fill={roomColor(room.type)}
                    stroke={selected ? "#ea580c" : "#94a3b8"}
                    strokeWidth={selected ? 2 : 1}
                    draggable={tool === "select"}
                    onClick={(e) => {
                      e.cancelBubble = true;
                      if (groupDrag.current) {
                        groupDrag.current = false;
                        return;
                      }
                      pick("room", room.id, e.evt.shiftKey);
                    }}
                    onDragStart={() => {
                      groupDrag.current = true;
                    }}
                    onDragEnd={(e) => onRoomDragEnd(room.id, e.target.x(), e.target.y(), room.x, room.y)}
                    onTransformEnd={(e) => onRoomTransformEnd(room.id, e.target as Konva.Rect)}
                  />
                  <Text
                    x={room.x + 8}
                    y={room.y + 8}
                    rotation={room.rotation}
                    text={`${room.name}\n${ftToDisplay(pxToFt(room.width), project.unit)} × ${ftToDisplay(pxToFt(room.height), project.unit)}`}
                    fontSize={12}
                    fill="#334155"
                    listening={false}
                  />
                </Group>
              );
            })}

            {floor.walls.map((wall) => {
              const selected = isSelected("wall", wall.id);
              const label = lengthBetween(wall.x1, wall.y1, wall.x2, wall.y2, project.unit);
              const midX = (wall.x1 + wall.x2) / 2;
              const midY = (wall.y1 + wall.y2) / 2;
              const horizontal = Math.abs(wall.x2 - wall.x1) >= Math.abs(wall.y2 - wall.y1);
              const chipW = Math.max(42, label.length * 7.4 + 10);
              const chipX = horizontal ? midX - chipW / 2 : midX + 10;
              const chipY = horizontal ? midY - 26 : midY - 9;
              return (
                <Group
                  key={wall.id}
                  draggable={tool === "select" || tool === "wall"}
                  dragDistance={3}
                  onDragStart={(e) => {
                    const name = e.target.name();
                    if (name === "wall-end" || name === "dim-chip") e.currentTarget.stopDrag();
                    else groupDrag.current = true;
                  }}
                  onDragEnd={(e) => {
                    const name = e.target.name();
                    if (name === "wall-end" || name === "dim-chip") return;
                    const node = e.currentTarget;
                    const dx = snapPx(node.x(), project.snapToGrid);
                    const dy = snapPx(node.y(), project.snapToGrid);
                    node.position({ x: 0, y: 0 });
                    dragGroup("wall", wall.id, wall.x1 + dx, wall.y1 + dy, wall.x1, wall.y1);
                  }}
                  onClick={(e) => {
                    e.cancelBubble = true;
                    if (groupDrag.current) {
                      groupDrag.current = false;
                      return;
                    }
                    pick("wall", wall.id, e.evt.shiftKey);
                  }}
                  onContextMenu={(e) => {
                    e.cancelBubble = true;
                    openMenu(e.evt, () => select({ kind: "wall", id: wall.id }));
                  }}
                >
                  <Line
                    points={[wall.x1, wall.y1, wall.x2, wall.y2]}
                    stroke={selected ? "#ea580c" : "#111827"}
                    strokeWidth={Math.max(wall.thickness, 8)}
                    lineCap="square"
                    hitStrokeWidth={18}
                    onMouseEnter={(e) => {
                      const stage = e.target.getStage();
                      if (stage && tool === "select") stage.container().style.cursor = "move";
                    }}
                    onMouseLeave={(e) => {
                      const stage = e.target.getStage();
                      if (stage) stage.container().style.cursor = "";
                    }}
                  />
                  <Rect
                    x={chipX}
                    y={chipY}
                    width={chipW}
                    height={20}
                    fill="#ffffff"
                    stroke="#1d4ed8"
                    strokeWidth={1}
                    cornerRadius={3}
                    name="dim-chip"
                    onMouseEnter={(e) => {
                      const stage = e.target.getStage();
                      if (stage) stage.container().style.cursor = "text";
                    }}
                    onMouseLeave={(e) => {
                      const stage = e.target.getStage();
                      if (stage) stage.container().style.cursor = "";
                    }}
                    onClick={(e) => {
                      e.cancelBubble = true;
                      select({ kind: "wall", id: wall.id });
                      const pos = e.target.getStage()?.getPointerPosition();
                      if (!pos) return;
                      openDim(pos, label, (feet) => {
                        usePlannerStore.getState().select({ kind: "wall", id: wall.id });
                        usePlannerStore.getState().setSelectionFeet("length", feet);
                      });
                    }}
                  />
                  <Text x={chipX + 5} y={chipY + 4} text={label} fontSize={12} fontStyle="bold" fill="#1d4ed8" listening={false} />
                  {selected && solo && (tool === "select" || tool === "wall") &&
                    (["start", "end"] as const).map((end) => (
                      <Circle
                        key={end}
                        name="wall-end"
                        x={end === "start" ? wall.x1 : wall.x2}
                        y={end === "start" ? wall.y1 : wall.y2}
                        radius={7}
                        fill="#ffffff"
                        stroke="#ea580c"
                        strokeWidth={2}
                        draggable
                        onMouseDown={(e) => {
                          e.cancelBubble = true;
                          e.target.getParent()?.stopDrag();
                        }}
                        onDragMove={(e) => {
                          e.cancelBubble = true;
                          const line = e.target.getParent()?.findOne("Line") as Konva.Line | undefined;
                          const px = e.target.x();
                          const py = e.target.y();
                          line?.points(
                            end === "start" ? [px, py, wall.x2, wall.y2] : [wall.x1, wall.y1, px, py],
                          );
                        }}
                        onDragEnd={(e) => {
                          e.cancelBubble = true;
                          const snap = usePlannerStore.getState().project.snapToGrid;
                          let x = snapPx(e.target.x(), snap);
                          let y = snapPx(e.target.y(), snap);
                          const others = usePlannerStore.getState().activeFloor().walls.filter((item) => item.id !== wall.id);
                          const joined = nearestWallPoint(x, y, others);
                          x = joined.x;
                          y = joined.y;
                          pushHistory();
                          updateWall(wall.id, end === "start" ? { x1: x, y1: y } : { x2: x, y2: y });
                        }}
                      />
                    ))}
                </Group>
              );
            })}

            {floor.openings.map((op) => {
              const selected = isSelected("opening", op.id);
              return (
                <Group
                  key={op.id}
                  x={op.x + op.width / 2}
                  y={op.y}
                  offsetX={op.width / 2}
                  rotation={op.rotation}
                  draggable={tool === "select"}
                  dragDistance={4}
                  onDragStart={(e) => {
                    const name = e.target.name();
                    if (name === "grow-handle" || name === "rotate-handle") e.currentTarget.stopDrag();
                    else groupDrag.current = true;
                  }}
                  onMouseDown={(e) => {
                    e.cancelBubble = true;
                  }}
                  onClick={(e) => {
                    e.cancelBubble = true;
                    if (groupDrag.current) {
                      groupDrag.current = false;
                      return;
                    }
                    const stage = e.target.getStage();
                    const ptr = stage?.getPointerPosition();
                    if (stage && ptr) {
                      const x = (ptr.x - stage.x()) / stage.scaleX();
                      const y = (ptr.y - stage.y()) / stage.scaleY();
                      if (usePlannerStore.getState().consumeAt(x, y)) return;
                    }
                    pick("opening", op.id, e.evt.shiftKey);
                  }}
                  onContextMenu={(e) => {
                    e.cancelBubble = true;
                    openMenu(e.evt, () => select({ kind: "opening", id: op.id }));
                  }}
                  onDragEnd={(e) => {
                    const name = e.target.name();
                    if (name === "grow-handle" || name === "rotate-handle") return;
                    const node = e.currentTarget;
                    dragGroup("opening", op.id, node.x() - op.width / 2, node.y(), op.x, op.y);
                  }}
                >
                  <Group scaleX={op.flipX ? -1 : 1} scaleY={op.flipY ? -1 : 1}>
                    <OpeningGraphic opening={op} selected={selected} />
                    <Text
                      y={16}
                      text={ftToDisplay(pxToFt(op.width), project.unit)}
                      fontSize={11}
                      fontStyle="bold"
                      fill="#1d4ed8"
                      onClick={(e) => {
                        e.cancelBubble = true;
                        select({ kind: "opening", id: op.id });
                        const pos = e.target.getStage()?.getPointerPosition();
                        if (!pos) return;
                        openDim(pos, ftToDisplay(pxToFt(op.width), project.unit), (feet) => {
                          usePlannerStore.getState().select({ kind: "opening", id: op.id });
                          usePlannerStore.getState().setSelectionFeet("width", feet);
                        });
                      }}
                    />
                  </Group>
                  {selected && solo && tool === "select" && (
                    <>
                      <GrowHandles width={op.width} height={16} edgesOnly onStart={(handle) => beginResize("opening", op.id, handle)} />
                      <RotateKnob
                        width={op.width}
                        height={24}
                        onCommit={(degrees) => {
                          pushHistory();
                          updateOpening(op.id, { rotation: degrees });
                        }}
                      />
                    </>
                  )}
                </Group>
              );
            })}

            {floor.furniture.map((item) => {
              const selected = isSelected("furniture", item.id);
              return (
                <Group
                  key={item.id}
                  x={item.x + item.width / 2}
                  y={item.y + item.height / 2}
                  offsetX={item.width / 2}
                  offsetY={item.height / 2}
                  rotation={item.rotation}
                  draggable={tool === "select"}
                  dragDistance={4}
                  onDragStart={(e) => {
                    const name = e.target.name();
                    if (name === "grow-handle" || name === "rotate-handle") e.currentTarget.stopDrag();
                    else groupDrag.current = true;
                  }}
                  onMouseDown={(e) => {
                    e.cancelBubble = true;
                  }}
                  onClick={(e) => {
                    e.cancelBubble = true;
                    if (groupDrag.current) {
                      groupDrag.current = false;
                      return;
                    }
                    const stage = e.target.getStage();
                    const ptr = stage?.getPointerPosition();
                    if (stage && ptr) {
                      const x = (ptr.x - stage.x()) / stage.scaleX();
                      const y = (ptr.y - stage.y()) / stage.scaleY();
                      if (usePlannerStore.getState().consumeAt(x, y)) return;
                    }
                    pick("furniture", item.id, e.evt.shiftKey);
                  }}
                  onContextMenu={(e) => {
                    e.cancelBubble = true;
                    openMenu(e.evt, () => select({ kind: "furniture", id: item.id }));
                  }}
                  onDragEnd={(e) => {
                    const name = e.target.name();
                    if (name === "grow-handle" || name === "rotate-handle") return;
                    const node = e.currentTarget;
                    dragGroup("furniture", item.id, node.x() - item.width / 2, node.y() - item.height / 2, item.x, item.y);
                  }}
                >
                  <Group
                    x={item.width / 2}
                    y={item.height / 2}
                    offsetX={item.width / 2}
                    offsetY={item.height / 2}
                    scaleX={item.flipX ? -1 : 1}
                    scaleY={item.flipY ? -1 : 1}
                  >
                    <FurnitureGraphic item={item} selected={selected} />
                    <Text
                      x={0}
                      y={item.height + 2}
                      text={ftToDisplay(pxToFt(item.width), project.unit)}
                      fontSize={11}
                      fontStyle="bold"
                      fill="#1d4ed8"
                      onClick={(e) => {
                        e.cancelBubble = true;
                        select({ kind: "furniture", id: item.id });
                        const pos = e.target.getStage()?.getPointerPosition();
                        if (!pos) return;
                        openDim(pos, ftToDisplay(pxToFt(item.width), project.unit), (feet) => {
                          usePlannerStore.getState().select({ kind: "furniture", id: item.id });
                          usePlannerStore.getState().setSelectionFeet("width", feet);
                        });
                      }}
                    />
                    <Text
                      x={54}
                      y={item.height + 2}
                      text={`× ${ftToDisplay(pxToFt(item.height), project.unit)}`}
                      fontSize={11}
                      fontStyle="bold"
                      fill="#1d4ed8"
                      onClick={(e) => {
                        e.cancelBubble = true;
                        select({ kind: "furniture", id: item.id });
                        const pos = e.target.getStage()?.getPointerPosition();
                        if (!pos) return;
                        openDim(pos, ftToDisplay(pxToFt(item.height), project.unit), (feet) => {
                          usePlannerStore.getState().select({ kind: "furniture", id: item.id });
                          usePlannerStore.getState().setSelectionFeet("height", feet);
                        });
                      }}
                    />
                  </Group>
                  {selected && solo && tool === "select" && (
                    <>
                      <GrowHandles width={item.width} height={item.height} onStart={(handle) => beginResize("furniture", item.id, handle)} />
                      <RotateKnob
                        width={item.width}
                        height={item.height}
                        onCommit={(degrees) => {
                          pushHistory();
                          updateFurniture(item.id, { rotation: degrees });
                        }}
                      />
                    </>
                  )}
                </Group>
              );
            })}

            {floor.measures.map((m) => {
              const midX = (m.x1 + m.x2) / 2;
              const midY = (m.y1 + m.y2) / 2;
              const label = lengthBetween(m.x1, m.y1, m.x2, m.y2, project.unit);
              return (
                <Group key={m.id}>
                  <Line
                    points={[m.x1, m.y1, m.x2, m.y2]}
                    stroke="#7c3aed"
                    strokeWidth={2}
                    dash={[8, 6]}
                    onClick={(e) => {
                      e.cancelBubble = true;
                      pick("measure", m.id, e.evt.shiftKey);
                    }}
                  />
                  <Circle x={m.x1} y={m.y1} radius={4} fill="#7c3aed" listening={false} />
                  <Circle x={m.x2} y={m.y2} radius={4} fill="#7c3aed" listening={false} />
                  <Text x={midX} y={midY - 14} text={label} fontSize={12} fill="#5b21b6" listening={false} />
                </Group>
              );
            })}

            {wallDraft && <Circle x={wallDraft.x1} y={wallDraft.y1} radius={6} fill="#f97316" listening={false} />}
            <Line ref={wallLineRef} stroke="#ea580c" strokeWidth={8} dash={[10, 6]} listening={false} visible={false} />
            <Rect ref={wallChipRef} fill="#ffffff" stroke="#1d4ed8" strokeWidth={1} cornerRadius={3} listening={false} visible={false} />
            <Text ref={wallLabelRef} fontSize={12} fontStyle="bold" fill="#1d4ed8" listening={false} visible={false} />
            {measureDraft && (
              <Circle x={measureDraft.x1} y={measureDraft.y1} radius={6} fill="#7c3aed" listening={false} />
            )}
            {marquee && (
              <Rect
                x={marquee.x}
                y={marquee.y}
                width={marquee.w}
                height={marquee.h}
                fill="rgba(37,99,235,0.12)"
                stroke="#2563eb"
                strokeWidth={1}
                dash={[4, 3]}
                listening={false}
              />
            )}

          </Layer>

          {project.showVastu && !architectural && (
            <Layer listening={false}>
              <Group x={48} y={48} rotation={project.northAngle}>
                <Circle radius={36} stroke="#0f766e" strokeWidth={2} />
                <Text x={-6} y={-52} text="N" fontSize={14} fill="#0f766e" fontStyle="bold" />
                <Text x={42} y={-6} text="E" fontSize={12} fill="#0f766e" />
                <Text x={-6} y={42} text="S" fontSize={12} fill="#0f766e" />
                <Text x={-52} y={-6} text="W" fontSize={12} fill="#0f766e" />
                <Arc angle={300} innerRadius={0} outerRadius={28} fill="#ccfbf1" opacity={0.5} rotation={-150} />
              </Group>
              <Text x={96} y={24} text="Vastu compass (rotate in Properties)" fontSize={11} fill="#0f766e" />
            </Layer>
          )}
        </Stage>
      </div>
      {architectural && (
        <Rulers width={size.w} height={size.h} scale={stageScale} origin={stagePos} />
      )}
      {dimEdit && (
        <form
          className="absolute z-40"
          style={{ left: dimEdit.x, top: dimEdit.y }}
          onSubmit={(e) => {
            e.preventDefault();
            const field = e.currentTarget.elements.namedItem("dim");
            if (field instanceof HTMLInputElement) commitDimEdit(field.value);
          }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <input
            name="dim"
            autoFocus
            defaultValue={dimEdit.value}
            aria-label="Edit dimension"
            onFocus={(e) => e.currentTarget.select()}
            onBlur={(e) => commitDimEdit(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                if (dimEditRef.current) dimEditRef.current.done = true;
                setDimEdit(null);
              }
            }}
            className="w-16 rounded border-2 border-blue-600 bg-white px-1 py-0.5 text-center text-xs font-bold text-blue-800 shadow outline-none"
          />
        </form>
      )}
      <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1 rounded-md border border-slate-300 bg-white p-1 shadow">
        <button type="button" className="h-7 w-7 rounded text-sm font-semibold hover:bg-slate-100" onClick={() => zoomBy(1 / 1.2)} aria-label="Zoom out">
          −
        </button>
        <button type="button" className="h-7 rounded px-2 text-xs hover:bg-slate-100" onClick={() => usePlannerStore.getState().requestFitToPlan()}>
          Fit
        </button>
        <button type="button" className="h-7 w-7 rounded text-sm font-semibold hover:bg-slate-100" onClick={() => zoomBy(1.2)} aria-label="Zoom in">
          +
        </button>
      </div>
      {menu && (
        <div
          className="fixed z-50 min-w-40 rounded-md border border-slate-200 bg-white py-1 text-xs shadow-lg"
          style={{ left: menu.x, top: menu.y }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {(
            [
              ["Copy", () => usePlannerStore.getState().copySelection()],
              ["Paste", () => usePlannerStore.getState().pasteClipboard()],
              ["Duplicate", () => usePlannerStore.getState().duplicateSelection()],
              ["Bring to front", () => usePlannerStore.getState().orderSelection("front")],
              ["Send to back", () => usePlannerStore.getState().orderSelection("back")],
              ["Rotate 90°", () => usePlannerStore.getState().rotateSelection(90)],
              ["Delete", () => usePlannerStore.getState().deleteSelection()],
            ] as const
          ).map(([label, action]) => (
            <button
              key={label}
              type="button"
              className="block w-full px-3 py-1.5 text-left hover:bg-amber-50"
              onClick={() => {
                action();
                setMenu(null);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {architectural && (
        <div className="pointer-events-none absolute bottom-3 left-8 z-20 rounded bg-white/90 px-2 py-1 text-[10px] text-slate-600 shadow">
          Two-finger swipe slides the page. Pinch to zoom. A quick drag selects a group.
        </div>
      )}
      {isEmpty && !dropActive && !architectural && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="max-w-sm rounded-xl border border-dashed border-slate-300 bg-white/95 px-6 py-5 text-center shadow-lg">
            <p className="text-sm font-semibold text-slate-800">Start your floor plan</p>
            <p className="mt-2 text-xs text-slate-600">
              Open <strong>Templates</strong> on the left and pick a 1 / 2 / 3 BHK layout, or switch to{" "}
              <strong>Objects</strong> and drag doors, rooms, and furniture here.
            </p>
          </div>
        </div>
      )}

      {!architectural && (
      <div className="pointer-events-none absolute bottom-3 left-3 flex flex-col gap-1">
        <div className="rounded-md bg-white/95 px-2 py-1 text-xs text-slate-600 shadow">
          Tool: {tool} · Zoom {(stageScale * 100).toFixed(0)}%
          {dropActive ? " · Drop to place" : ""}
        </div>
        <div className="flex items-center gap-1 rounded-md bg-white/95 px-2 py-1 text-[10px] text-slate-500 shadow">
          <span className="inline-block h-0.5 w-12 bg-slate-800" />
          <span>{GRID_FT}′ scale · {PX_PER_FT}px/ft</span>
        </div>
      </div>
      )}
    </div>
  );
}

function Rulers({
  width,
  height,
  scale,
  origin,
}: {
  width: number;
  height: number;
  scale: number;
  origin: { x: number; y: number };
}) {
  const ticks: number[] = [];
  const foot = PX_PER_FT * scale;
  if (foot > 0) {
    const startPx = Math.min(-origin.x, -origin.y);
    const endPx = Math.max(width - origin.x, height - origin.y);
    const first = Math.max(-200, Math.floor(startPx / foot / 2) * 2 - 2);
    const last = Math.min(400, Math.ceil(endPx / foot / 2) * 2 + 2);
    for (let ft = first; ft <= last; ft += 2) ticks.push(ft);
  }
  return (
    <div className="pointer-events-none absolute inset-0 z-10">
      <div className="absolute left-0 right-0 top-0 h-5 bg-white/90 text-[10px] text-slate-500">
        {ticks.map((ft) => {
          const x = origin.x + ft * PX_PER_FT * scale;
          if (x < 8 || x > width - 8) return null;
          return (
            <span key={`t-${ft}`} className="absolute top-0.5" style={{ left: x }}>
              {ft}
            </span>
          );
        })}
      </div>
      <div className="absolute bottom-0 left-0 top-5 w-6 bg-white/90 text-[10px] text-slate-500">
        {ticks.map((ft) => {
          const y = origin.y + ft * PX_PER_FT * scale;
          if (y < 20 || y > height - 8) return null;
          return (
            <span key={`l-${ft}`} className="absolute left-0.5" style={{ top: y }}>
              {ft}
            </span>
          );
        })}
      </div>
    </div>
  );
}

