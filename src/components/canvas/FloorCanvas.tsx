"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Circle, Layer, Line, Rect, Stage, Text } from "react-konva";
import type Konva from "konva";
import { OutlineList } from "@/components/canvas/OutlineList";
import { ScaleBar } from "@/components/canvas/ScaleBar";
import { useItemCallbacks, type ResizeSession } from "@/components/canvas/useItemCallbacks";
import { CompassOverlay } from "@/components/canvas/CompassOverlay";
import { ContextMenu } from "@/components/canvas/ContextMenu";
import { DimensionEditor, type DimensionEdit } from "@/components/canvas/DimensionEditor";
import { FurnitureItem } from "@/components/canvas/FurnitureItem";
import { GridLayer } from "@/components/canvas/GridLayer";
import { GroupSelection } from "@/components/canvas/GroupSelection";
import { MeasureItem } from "@/components/canvas/MeasureItem";
import { OpeningItem } from "@/components/canvas/OpeningItem";
import { RoomItem } from "@/components/canvas/RoomItem";
import { Rulers } from "@/components/canvas/Rulers";
import { SelectionToolbar } from "@/components/canvas/SelectionToolbar";
import { WallItem } from "@/components/canvas/WallItem";
import { GhostFloor } from "@/components/canvas/GhostFloor";
import { StructureOverlay } from "@/components/canvas/StructureOverlay";
import { WiringLines } from "@/components/canvas/WiringLines";
import { isWiringSymbol } from "@/lib/electrical/points";
import { registerStage } from "@/components/canvas/stageRegistry";
import {
  CANVAS_HOST_ID,
  clientToWorld,
  currentView,
  rememberPointer,
  setViewLive,
  suspendHitsWhileMoving,
  worldPointer,
  zoomAbout,
  zoomBy,
} from "@/components/canvas/viewport";
import { MAX_ZOOM, MIN_BOX_PX, MIN_ZOOM } from "@/lib/constants";
import { computeFitView } from "@/lib/geometry/fitView";
import { itemsInBox } from "@/lib/geometry/marquee";
import { resizeFromHandle } from "@/lib/geometry/resizeHandle";
import { selectionBounds } from "@/lib/geometry/transform";
import { getStage } from "@/components/canvas/stageRegistry";
import { orthogonalWallEnd } from "@/lib/geometry/walls";
import { usePlannerStore } from "@/lib/store/plannerStore";
import { lengthBetween, snapPx } from "@/lib/units";
import type { Selection, SelectableKind } from "@/lib/types";

const DEFAULT_SIZE = { w: 1200, h: 800 };
/** Pixels the pointer must travel before a press on empty canvas becomes a marquee, or a draw press becomes a drag. */
const DRAG_START_PX = 5;

type DrawKind = "wall" | "measure";

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return el?.tagName === "INPUT" || el?.tagName === "TEXTAREA" || el?.tagName === "SELECT" || !!el?.isContentEditable;
}

const MemoRulers = memo(Rulers);

export function FloorCanvas() {
  const stageRef = useRef<Konva.Stage>(null);
  const hostRef = useRef<HTMLDivElement>(null);

  const project = usePlannerStore((s) => s.project);
  const tool = usePlannerStore((s) => s.tool);
  const selection = usePlannerStore((s) => s.selection);
  const wallDraft = usePlannerStore((s) => s.wallDraft);
  const measureDraft = usePlannerStore((s) => s.measureDraft);
  const stageScale = usePlannerStore((s) => s.stageScale);
  const stagePos = usePlannerStore((s) => s.stagePos);
  const fitPlanNonce = usePlannerStore((s) => s.fitPlanNonce);
  const layers = project.layers;
  const floor = project.floors.find((f) => f.id === project.activeFloorId) ?? project.floors[0];
  const belowFloor = project.floors.filter((f) => f.level < floor.level).sort((a, b) => b.level - a.level)[0];

  const [size, setSize] = useState(DEFAULT_SIZE);
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [dimEdit, setDimEdit] = useState<DimensionEdit | null>(null);

  const panning = useRef<{ x: number; y: number; sx: number; sy: number } | null>(null);
  const didPan = useRef(false);
  const spacePan = useRef(false);
  const marqueeRef = useRef<{ x1: number; y1: number; x2: number; y2: number; shift: boolean } | null>(null);
  const grabRef = useRef<{ clientX: number; clientY: number; worldX: number; worldY: number; shift: boolean } | null>(null);
  const resizeRef = useRef<ResizeSession | null>(null);
  const pinching = useRef(false);
  const previewLine = useRef<Konva.Line>(null);
  const previewLabel = useRef<Konva.Text>(null);
  const previewChip = useRef<Konva.Rect>(null);
  const drawCleanup = useRef<(() => void) | null>(null);

  const solo = selection.length === 1;
  const selectedKeys = useMemo(() => new Set(selection.map((s) => `${s.kind}:${s.id}`)), [selection]);
  const isSelected = (kind: SelectableKind, id: string) => selectedKeys.has(`${kind}:${id}`);
  const bounds = useMemo(() => (selection.length ? selectionBounds(floor, selection) : null), [floor, selection]);

  useEffect(() => {
    registerStage(stageRef.current);
    return () => registerStage(null);
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const measure = () => setSize({ w: host.clientWidth, h: host.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  // Wheel: pinch and mouse wheels zoom about the pointer; a two-finger swipe slides the page.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const onWheel = (evt: WheelEvent) => {
      evt.preventDefault();
      const rect = host.getBoundingClientRect();
      const lineUnit = evt.deltaMode === 1 ? 16 : evt.deltaMode === 2 ? rect.height : 1;
      const dx = evt.deltaX * lineUnit;
      const dy = evt.deltaY * lineUnit;
      const notchedWheel = evt.deltaMode !== 0 || (evt.deltaX === 0 && Number.isInteger(evt.deltaY) && Math.abs(evt.deltaY) >= 50);
      if (evt.ctrlKey || evt.metaKey || notchedWheel) {
        const speed = evt.ctrlKey ? 0.01 : 0.0015;
        suspendHitsWhileMoving();
        zoomAbout(currentView().scale * Math.exp(-dy * speed), evt.clientX - rect.left, evt.clientY - rect.top);
        return;
      }
      suspendHitsWhileMoving();
      const view = currentView();
      setViewLive(view.scale, { x: view.pos.x - dx, y: view.pos.y - dy });
    };
    host.addEventListener("wheel", onWheel, { passive: false });
    return () => host.removeEventListener("wheel", onWheel);
  }, []);

  // Two fingers pinch to zoom and drag to pan. Touch pointers are tracked on the host in the capture phase so the
  // stage never sees the second finger as a draw or a drag.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const touches = new Map<number, { x: number; y: number }>();
    let start: { dist: number; world: { x: number; y: number }; scale: number } | null = null;
    const geometry = () => {
      const [a, b] = [...touches.values()];
      return { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
    };
    const local = (e: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "touch") return;
      touches.set(e.pointerId, local(e));
      if (touches.size < 2) return;
      e.stopPropagation();
      pinching.current = true;
      getStage()?.stopDrag();
      grabRef.current = null;
      marqueeRef.current = null;
      setMarquee(null);
      const g = geometry();
      const view = currentView();
      start = { dist: g.dist, scale: view.scale, world: { x: (g.cx - view.pos.x) / view.scale, y: (g.cy - view.pos.y) / view.scale } };
    };
    const onMove = (e: PointerEvent) => {
      if (!touches.has(e.pointerId)) return;
      touches.set(e.pointerId, local(e));
      if (!pinching.current || !start || touches.size < 2) return;
      e.stopPropagation();
      const g = geometry();
      const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, start.scale * (g.dist / start.dist)));
      setViewLive(next, { x: g.cx - start.world.x * next, y: g.cy - start.world.y * next });
    };
    const onUp = (e: PointerEvent) => {
      if (!touches.delete(e.pointerId)) return;
      if (pinching.current) e.stopPropagation();
      start = null;
      // stay in pinch mode until every finger is up, so a leftover finger does not start a drag
      if (touches.size === 0) pinching.current = false;
    };
    host.addEventListener("pointerdown", onDown, true);
    host.addEventListener("pointermove", onMove, true);
    host.addEventListener("pointerup", onUp, true);
    host.addEventListener("pointercancel", onUp, true);
    return () => {
      host.removeEventListener("pointerdown", onDown, true);
      host.removeEventListener("pointermove", onMove, true);
      host.removeEventListener("pointerup", onUp, true);
      host.removeEventListener("pointercancel", onUp, true);
    };
  }, []);

  // Space held = pan with the primary button.
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.code !== "Space" || isTyping(event.target)) return;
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
    const current = usePlannerStore.getState().activeFloor();
    const host = hostRef.current;
    if (!host || (!current.rooms.length && !current.furniture.length && !current.walls.length)) return;
    const { scale, x, y } = computeFitView(current, host.clientWidth, host.clientHeight);
    setViewLive(scale, { x, y });
  }, [fitPlanNonce]);

  // Cursor follows the tool.
  useEffect(() => {
    const container = stageRef.current?.container();
    if (container) container.style.cursor = tool === "pan" ? "grab" : tool === "select" ? "" : "crosshair";
  }, [tool]);

  const hidePreview = () => {
    previewLine.current?.visible(false);
    previewLabel.current?.visible(false);
    previewChip.current?.visible(false);
    previewLine.current?.getLayer()?.batchDraw();
  };

  // Drop the live preview when a draft ends by any route (Esc, tool change, floor change).
  useEffect(() => {
    if (!wallDraft && !measureDraft) hidePreview();
  }, [wallDraft, measureDraft]);

  useEffect(
    () => () => {
      drawCleanup.current?.();
    },
    [],
  );

  // ---- wall and measure drawing: click-click or press-drag-release, with a live preview that bypasses React ----

  const paintPreview = (kind: DrawKind, clientX: number, clientY: number, shift: boolean) => {
    const state = usePlannerStore.getState();
    const draft = kind === "wall" ? state.wallDraft : state.measureDraft;
    const world = clientToWorld(clientX, clientY);
    if (!draft || !world) return;
    const end = kind === "wall" ? orthogonalWallEnd(draft.x1, draft.y1, world.x, world.y, state.project.snapToGrid) : state.measureEnd(world.x, world.y, shift);
    const label = lengthBetween(draft.x1, draft.y1, end.x, end.y, state.project.unit);
    const chipW = Math.max(42, label.length * 7.4 + 10);
    const midX = (draft.x1 + end.x) / 2;
    const midY = (draft.y1 + end.y) / 2;
    const horizontal = Math.abs(end.x - draft.x1) >= Math.abs(end.y - draft.y1);
    const color = kind === "wall" ? "#ea580c" : "#7c3aed";
    const line = previewLine.current;
    line?.stroke(color);
    line?.strokeWidth(kind === "wall" ? 8 : 2);
    line?.points([draft.x1, draft.y1, end.x, end.y]);
    line?.visible(true);
    previewChip.current?.stroke(color);
    previewChip.current?.position({ x: midX - chipW / 2, y: horizontal ? midY - 30 : midY - 10 });
    previewChip.current?.size({ width: chipW, height: 20 });
    previewChip.current?.visible(true);
    previewLabel.current?.fill(color);
    previewLabel.current?.position({ x: midX - chipW / 2 + 5, y: horizontal ? midY - 26 : midY - 6 });
    previewLabel.current?.text(label);
    previewLabel.current?.visible(true);
    line?.getLayer()?.batchDraw();
  };

  const beginDrawGesture = (kind: DrawKind, clientX: number, clientY: number) => {
    drawCleanup.current?.();
    const state = usePlannerStore.getState();
    const secondClick = Boolean(kind === "wall" ? state.wallDraft : state.measureDraft);
    if (!secondClick) {
      const world = clientToWorld(clientX, clientY);
      if (world) (kind === "wall" ? state.armWall : state.armMeasure)(world.x, world.y);
    }
    let dragging = false;
    const move = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - clientX, ev.clientY - clientY) > DRAG_START_PX) dragging = true;
      paintPreview(kind, ev.clientX, ev.clientY, ev.shiftKey);
    };
    const cleanup = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
    const up = (ev: PointerEvent) => {
      cleanup();
      drawCleanup.current = null;
      if (dragging || secondClick) {
        const world = clientToWorld(ev.clientX, ev.clientY);
        const store = usePlannerStore.getState();
        if (world) {
          if (kind === "wall") store.finishWall(world.x, world.y, true);
          else store.finishMeasure(world.x, world.y, true, ev.shiftKey);
        }
      }
      if (!usePlannerStore.getState()[kind === "wall" ? "wallDraft" : "measureDraft"]) hidePreview();
    };
    drawCleanup.current = cleanup;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  const { callbacks, guides } = useItemCallbacks({
    stageRef,
    resizeRef,
    openDimension: (point, value, commit) => setDimEdit({ x: point.x - 24, y: point.y - 14, value, commit }),
    openMenu: (evt) => setMenu({ x: evt.clientX, y: evt.clientY }),
  });

  const applyResize = (pointer: { x: number; y: number }, shift: boolean, snap: boolean) => {
    const session = resizeRef.current;
    if (!session) return;
    const state = usePlannerStore.getState();
    const current = state.activeFloor();
    const compute = (box: { x: number; y: number; width: number; height: number; rotation: number }) => {
      const next = resizeFromHandle(box, session.handle, pointer, shift);
      return {
        x: snap ? snapPx(next.x, true) : next.x,
        y: snap ? snapPx(next.y, true) : next.y,
        width: snap ? Math.max(MIN_BOX_PX, snapPx(next.width, true)) : next.width,
        height: snap ? Math.max(MIN_BOX_PX, snapPx(next.height, true)) : next.height,
      };
    };
    if (session.kind === "room") {
      const room = current.rooms.find((r) => r.id === session.id);
      if (room) state.updateRoom(room.id, compute(room));
    } else if (session.kind === "furniture") {
      const item = current.furniture.find((f) => f.id === session.id);
      if (item) state.updateFurniture(item.id, compute(item));
    } else {
      const opening = current.openings.find((o) => o.id === session.id);
      if (!opening) return;
      const next = compute({ x: opening.x, y: opening.y - 8, width: opening.width, height: 16, rotation: opening.rotation });
      state.updateOpening(opening.id, { x: next.x, width: next.width });
    }
  };

  // ---- stage events ----

  const onStageClick = (e: Konva.KonvaEventObject<PointerEvent>) => {
    if (pinching.current) return;
    if (e.target !== e.target.getStage()) return;
    if (didPan.current) {
      didPan.current = false;
      return;
    }
    const world = worldPointer(stageRef.current);
    if (!world) return;
    const state = usePlannerStore.getState();
    if (state.consumeDrawClick()) return;
    if (state.pendingFootprint) {
      state.placeFootprint(state.pendingFootprint.widthFt, state.pendingFootprint.heightFt, world.x, world.y, state.pendingFootprint.shape);
      return;
    }
    if (state.tool === "select" || state.tool === "pan") {
      if (state.placementCatalogId) state.placeCatalogAt(world.x, world.y);
      else if (state.tool === "select") state.select(null);
      return;
    }
    state.canvasClick(world.x, world.y);
  };

  const startPan = (clientX: number, clientY: number) => {
    const view = currentView();
    panning.current = { x: clientX, y: clientY, sx: view.pos.x, sy: view.pos.y };
    const container = stageRef.current?.container();
    if (container) container.style.cursor = "grabbing";
  };

  const onMouseDown = (e: Konva.KonvaEventObject<PointerEvent>) => {
    if (pinching.current) return;
    const here = worldPointer(e.target.getStage());
    if (here) rememberPointer(here);
    const onEmpty = e.target === e.target.getStage();
    const wantsPan = e.evt.button === 1 || spacePan.current || tool === "pan";
    if (wantsPan) {
      e.evt.preventDefault();
      startPan(e.evt.clientX, e.evt.clientY);
      return;
    }
    if (e.evt.button !== 0) return;
    if (tool === "wall" || tool === "measure") {
      if (!onEmpty) {
        // clicking an existing item abandons the half-drawn line and lets the item be selected
        usePlannerStore.setState(tool === "wall" ? { wallDraft: null } : { measureDraft: null });
        hidePreview();
        return;
      }
      beginDrawGesture(tool, e.evt.clientX, e.evt.clientY);
      return;
    }
    if (tool !== "select") return;
    const state = usePlannerStore.getState();
    if (state.pendingFootprint || state.placementCatalogId) return;
    if (onEmpty) {
      const world = worldPointer(e.target.getStage());
      if (world) grabRef.current = { clientX: e.evt.clientX, clientY: e.evt.clientY, worldX: world.x, worldY: world.y, shift: e.evt.shiftKey };
    }
  };

  const onMouseMove = (e: Konva.KonvaEventObject<PointerEvent>) => {
    if (pinching.current) return;
    const here = worldPointer(e.target.getStage());
    if (here) rememberPointer(here);
    const grab = grabRef.current;
    if (grab && !marqueeRef.current && Math.hypot(e.evt.clientX - grab.clientX, e.evt.clientY - grab.clientY) > DRAG_START_PX) {
      marqueeRef.current = { x1: grab.worldX, y1: grab.worldY, x2: grab.worldX, y2: grab.worldY, shift: grab.shift };
    }
    const box = marqueeRef.current;
    if (box) {
      const world = worldPointer(e.target.getStage());
      if (!world) return;
      box.x2 = world.x;
      box.y2 = world.y;
      setMarquee({ x: Math.min(box.x1, world.x), y: Math.min(box.y1, world.y), w: Math.abs(world.x - box.x1), h: Math.abs(world.y - box.y1) });
      return;
    }
    if (resizeRef.current) {
      const world = worldPointer(e.target.getStage());
      if (world) applyResize(world, e.evt.shiftKey, false);
      return;
    }
    if (panning.current) {
      const dx = e.evt.clientX - panning.current.x;
      const dy = e.evt.clientY - panning.current.y;
      if (Math.hypot(dx, dy) > 3) didPan.current = true;
      setViewLive(currentView().scale, { x: panning.current.sx + dx, y: panning.current.sy + dy });
      return;
    }
    // click-click drawing: follow the pointer between the two clicks
    const state = usePlannerStore.getState();
    if (!drawCleanup.current) {
      if (state.tool === "wall" && state.wallDraft) paintPreview("wall", e.evt.clientX, e.evt.clientY, e.evt.shiftKey);
      else if (state.tool === "measure" && state.measureDraft) paintPreview("measure", e.evt.clientX, e.evt.clientY, e.evt.shiftKey);
    }
  };

  const onMouseUp = () => {
    if (resizeRef.current) {
      const world = worldPointer(stageRef.current);
      if (world && project.snapToGrid) applyResize(world, false, true);
      resizeRef.current = null;
    }
    const box = marqueeRef.current;
    if (box) {
      marqueeRef.current = null;
      setMarquee(null);
      const width = Math.abs(box.x2 - box.x1);
      const height = Math.abs(box.y2 - box.y1);
      const state = usePlannerStore.getState();
      didPan.current = true;
      const hits = itemsInBox(state.activeFloor(), Math.min(box.x1, box.x2), Math.min(box.y1, box.y2), width, height);
      if (box.shift) {
        const merged = new Map<string, Selection>();
        for (const item of [...state.selection, ...hits]) merged.set(`${item.kind}:${item.id}`, item);
        state.selectMany([...merged.values()]);
      } else {
        state.selectMany(hits);
      }
    }
    grabRef.current = null;
    if (panning.current) {
      panning.current = null;
      const container = stageRef.current?.container();
      if (container) container.style.cursor = tool === "pan" ? "grab" : "";
    }
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#f4f6f8]">
      <div
        id={CANVAS_HOST_ID}
        ref={hostRef}
        role="application"
        aria-label="Floor plan canvas. Tab to the item list to select items with the keyboard."
        className="h-full desk:min-h-[480px] w-full touch-none"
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
          onPointerDown={onMouseDown}
          onPointerMove={onMouseMove}
          onPointerUp={onMouseUp}
          onPointerClick={onStageClick}
          onContextMenu={(e) => {
            e.evt.preventDefault();
            if (e.target === e.target.getStage()) setMenu({ x: e.evt.clientX, y: e.evt.clientY });
          }}
        >
          {project.showGrid ? <GridLayer width={size.w} height={size.h} scale={stageScale} origin={stagePos} /> : <Layer listening={false} />}

          {layers.below && belowFloor && (
            <Layer listening={false}>
              <GhostFloor floor={belowFloor} />
            </Layer>
          )}

          <Layer>
            {floor.rooms.map((room) => (
              <RoomItem key={room.id} room={room} selected={isSelected("room", room.id)} solo={solo} tool={tool} unit={project.unit} dims={layers.dimensions} cb={callbacks} />
            ))}
            {floor.walls.map((wall) => (
              <WallItem key={wall.id} wall={wall} selected={isSelected("wall", wall.id)} solo={solo} tool={tool} unit={project.unit} snap={project.snapToGrid} dims={layers.dimensions} cb={callbacks} />
            ))}
            {layers.openings &&
              floor.openings.map((opening) => (
                <OpeningItem key={opening.id} opening={opening} selected={isSelected("opening", opening.id)} solo={solo} tool={tool} unit={project.unit} dims={layers.dimensions} cb={callbacks} />
              ))}
            {floor.furniture.map((item) =>
              (isWiringSymbol(item.catalogId) ? layers.wiring : layers.furniture) ? (
                <FurnitureItem key={item.id} item={item} selected={isSelected("furniture", item.id)} solo={solo} tool={tool} unit={project.unit} dims={layers.dimensions} cb={callbacks} />
              ) : null,
            )}
            {layers.wiring && <WiringLines floor={floor} />}
            {layers.structure && <StructureOverlay project={project} floorId={floor.id} />}
            {layers.measures &&
              floor.measures.map((m) => (
              <MeasureItem key={m.id} line={m} unit={project.unit} selected={isSelected("measure", m.id)} solo={solo} tool={tool} cb={callbacks} />
            ))}

            {selection.length > 1 && tool === "select" && bounds && <GroupSelection bounds={bounds} />}
            {guides.map((g, i) => (
              <Line
                key={`${g.axis}-${g.at}-${i}`}
                points={g.axis === "x" ? [g.at, g.from, g.at, g.to] : [g.from, g.at, g.to, g.at]}
                stroke="#ec4899"
                strokeWidth={1}
                dash={[5, 4]}
                strokeScaleEnabled={false}
                listening={false}
              />
            ))}

            {wallDraft && <Circle x={wallDraft.x1} y={wallDraft.y1} radius={6} fill="#f97316" listening={false} />}
            {measureDraft && <Circle x={measureDraft.x1} y={measureDraft.y1} radius={6} fill="#7c3aed" listening={false} />}
            <Line ref={previewLine} stroke="#ea580c" strokeWidth={8} dash={[10, 6]} listening={false} visible={false} />
            <Rect ref={previewChip} fill="#ffffff" stroke="#1d4ed8" strokeWidth={1} cornerRadius={3} listening={false} visible={false} />
            <Text ref={previewLabel} fontSize={12} fontStyle="bold" fill="#1d4ed8" listening={false} visible={false} />
            {marquee && (
              <Rect x={marquee.x} y={marquee.y} width={marquee.w} height={marquee.h} fill="rgba(37,99,235,0.12)" stroke="#2563eb" strokeWidth={1} dash={[4, 3]} strokeScaleEnabled={false} listening={false} />
            )}
          </Layer>
        </Stage>
      </div>

      <OutlineList floor={floor} selection={selection} unit={project.unit} />
      <ScaleBar scale={stageScale} unit={project.unit} />
      <MemoRulers width={size.w} height={size.h} scale={stageScale} origin={stagePos} />
      {project.showVastu && <CompassOverlay northAngle={project.northAngle} />}
      {bounds && tool === "select" && !marquee && (
        <SelectionToolbar bounds={bounds} scale={stageScale} origin={stagePos} viewport={size} />
      )}
      {dimEdit && <DimensionEditor key={`${dimEdit.x}-${dimEdit.y}`} edit={dimEdit} onClose={() => setDimEdit(null)} />}

      <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1 rounded-md border border-slate-300 bg-white p-1 shadow">
        <button type="button" className="h-7 w-7 rounded text-sm font-semibold hover:bg-slate-100 pointer-coarse:h-11 pointer-coarse:w-11 pointer-coarse:text-lg" onClick={() => zoomBy(1 / 1.25)} aria-label="Zoom out">
          −
        </button>
        <button type="button" className="h-7 rounded px-2 text-xs hover:bg-slate-100 pointer-coarse:h-11 pointer-coarse:px-3 pointer-coarse:text-sm" onClick={() => usePlannerStore.getState().requestFitToPlan()}>
          Fit
        </button>
        <button type="button" className="h-7 w-7 rounded text-sm font-semibold hover:bg-slate-100 pointer-coarse:h-11 pointer-coarse:w-11 pointer-coarse:text-lg" onClick={() => zoomBy(1.25)} aria-label="Zoom in">
          +
        </button>
      </div>

      {menu && <ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)} />}

      <div className="pointer-events-none absolute bottom-3 left-8 z-20 hidden rounded bg-white/90 px-2 py-1 text-[10px] text-slate-600 shadow desk:block">
        Drag on empty space to select. Two fingers, Space+drag or the Pan tool move the page. Pinch or Ctrl/⌘+scroll zooms.
      </div>
    </div>
  );
}
