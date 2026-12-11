"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Circle, Layer, Line, Rect, Stage, Text } from "react-konva";
import type Konva from "konva";
import { CompassOverlay } from "@/components/canvas/CompassOverlay";
import { ContextMenu } from "@/components/canvas/ContextMenu";
import { DimensionEditor, type DimensionEdit } from "@/components/canvas/DimensionEditor";
import { FurnitureItem } from "@/components/canvas/FurnitureItem";
import { GridLayer } from "@/components/canvas/GridLayer";
import { OpeningItem } from "@/components/canvas/OpeningItem";
import { ArchitecturalRoom } from "@/components/canvas/ArchitecturalRoom";
import { Rulers } from "@/components/canvas/Rulers";
import { WallItem } from "@/components/canvas/WallItem";
import type { ItemCallbacks } from "@/components/canvas/interaction";
import { registerStage } from "@/components/canvas/stageRegistry";
import {
  CANVAS_HOST_ID,
  clampZoom,
  getCanvasHost,
  worldPointer,
  zoomAbout,
  zoomBy,
} from "@/components/canvas/viewport";
import { MIN_BOX_PX } from "@/lib/constants";
import { computeFitView } from "@/lib/geometry/fitView";
import { itemsInBox } from "@/lib/geometry/marquee";
import { resizeFromHandle, type HandleId } from "@/lib/geometry/resizeHandle";
import { orthogonalWallEnd } from "@/lib/geometry/walls";
import { usePlannerStore } from "@/lib/store/plannerStore";
import { ftToDisplay, lengthBetween, pxToFt, snapPx } from "@/lib/units";
import type { SelectableKind } from "@/lib/types";

const DEFAULT_SIZE = { w: 1200, h: 800 };
/** Hold this long on empty canvas to pan; move sooner than this and it becomes a marquee. */
const PAN_HOLD_MS = 180;
const DRAG_START_PX = 6;

type Grab = { clientX: number; clientY: number; sx: number; sy: number; worldX: number; worldY: number; mode: "pending" | "marquee" | "pan" };

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return el?.tagName === "INPUT" || el?.tagName === "TEXTAREA" || el?.tagName === "SELECT" || !!el?.isContentEditable;
}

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
  const floor = project.floors.find((f) => f.id === project.activeFloorId) ?? project.floors[0];

  const [size, setSize] = useState(DEFAULT_SIZE);
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [dimEdit, setDimEdit] = useState<DimensionEdit | null>(null);

  const panning = useRef<{ x: number; y: number; sx: number; sy: number } | null>(null);
  const didPan = useRef(false);
  const spacePan = useRef(false);
  const dragClick = useRef(false);
  const marqueeRef = useRef<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const grabRef = useRef<Grab | null>(null);
  const grabTimer = useRef<number | null>(null);
  const resizeRef = useRef<{ kind: "room" | "furniture" | "opening"; id: string; handle: HandleId } | null>(null);
  const wallLineRef = useRef<Konva.Line>(null);
  const wallLabelRef = useRef<Konva.Text>(null);
  const wallChipRef = useRef<Konva.Rect>(null);
  const wallCleanup = useRef<(() => void) | null>(null);

  const solo = selection.length === 1;
  const isSelected = (kind: SelectableKind, id: string) => selection.some((item) => item.kind === kind && item.id === id);

  useEffect(() => {
    registerStage(stageRef.current);
    return () => registerStage(null);
  }, []);

  // Track the host size so the stage always fills it, including when side panels change.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const measure = () => setSize({ w: host.clientWidth, h: host.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  // Wheel: pinch (ctrlKey) zooms about the pointer, a two-finger swipe slides the page.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const onWheel = (evt: WheelEvent) => {
      evt.preventDefault();
      const rect = host.getBoundingClientRect();
      const view = usePlannerStore.getState();
      const unit = evt.deltaMode === 1 ? 16 : evt.deltaMode === 2 ? rect.height : 1;
      const dx = evt.deltaX * unit;
      const dy = evt.deltaY * unit;
      if (evt.ctrlKey) {
        zoomAbout(clampZoom(view.stageScale * Math.exp(-dy * 0.002)), evt.clientX - rect.left, evt.clientY - rect.top);
        return;
      }
      view.setStageView(view.stageScale, { x: view.stagePos.x - dx, y: view.stagePos.y - dy });
    };
    host.addEventListener("wheel", onWheel, { passive: false });
    return () => host.removeEventListener("wheel", onWheel);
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
    const state = usePlannerStore.getState();
    const current = state.activeFloor();
    const host = hostRef.current;
    if (!host || (!current.rooms.length && !current.furniture.length && !current.walls.length)) return;
    const { scale, x, y } = computeFitView(current, host.clientWidth, host.clientHeight);
    state.setStageView(scale, { x, y });
  }, [fitPlanNonce]);

  useEffect(
    () => () => {
      wallCleanup.current?.();
      if (grabTimer.current) window.clearTimeout(grabTimer.current);
    },
    [],
  );

  const pointerToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const rect = getCanvasHost()?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return { x: (clientX - rect.left - stagePos.x) / stageScale, y: (clientY - rect.top - stagePos.y) / stageScale };
    },
    [stagePos, stageScale],
  );

  // ---- wall drawing: click-click or press-drag-release, with a live preview that bypasses React ----

  const hideWallPreview = () => {
    wallLineRef.current?.visible(false);
    wallLabelRef.current?.visible(false);
    wallChipRef.current?.visible(false);
    wallLineRef.current?.getLayer()?.batchDraw();
  };

  const paintWallPreview = (clientX: number, clientY: number) => {
    const state = usePlannerStore.getState();
    const draft = state.wallDraft;
    if (!draft) return;
    const world = pointerToWorld(clientX, clientY);
    const end = orthogonalWallEnd(draft.x1, draft.y1, world.x, world.y, state.project.snapToGrid);
    const label = lengthBetween(draft.x1, draft.y1, end.x, end.y, state.project.unit);
    const horizontal = Math.abs(end.x - draft.x1) >= Math.abs(end.y - draft.y1);
    const textX = horizontal ? (draft.x1 + end.x) / 2 - 20 : (draft.x1 + end.x) / 2 + 12;
    const textY = horizontal ? (draft.y1 + end.y) / 2 - 24 : (draft.y1 + end.y) / 2 - 8;
    wallLineRef.current?.points([draft.x1, draft.y1, end.x, end.y]);
    wallLineRef.current?.visible(true);
    wallChipRef.current?.position({ x: textX - 5, y: textY - 3 });
    wallChipRef.current?.size({ width: Math.max(42, label.length * 7.4 + 10), height: 18 });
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
      if (Math.hypot(ev.clientX - clientX, ev.clientY - clientY) > DRAG_START_PX) dragging = true;
      paintWallPreview(ev.clientX, ev.clientY);
    };
    const cleanup = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
    const up = (ev: MouseEvent) => {
      cleanup();
      wallCleanup.current = null;
      if (dragging || secondClick) {
        const world = pointerToWorld(ev.clientX, ev.clientY);
        usePlannerStore.getState().finishWall(world.x, world.y, true);
      }
      hideWallPreview();
    };
    wallCleanup.current = cleanup;
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  };

  // ---- shared item behaviour ----

  const callbacks: ItemCallbacks = {
    pick: (kind, id, shift) => {
      const state = usePlannerStore.getState();
      if (shift) state.toggleSelect({ kind, id });
      else state.select({ kind, id });
    },
    dragGroup: (kind, id, nextX, nextY, originX, originY) => {
      const state = usePlannerStore.getState();
      if (!state.selection.some((item) => item.kind === kind && item.id === id)) state.select({ kind, id });
      const snap = state.project.snapToGrid;
      state.moveSelection(snapPx(nextX - originX, snap), snapPx(nextY - originY, snap));
    },
    markDrag: () => {
      dragClick.current = true;
    },
    consumeDragClick: () => {
      const was = dragClick.current;
      dragClick.current = false;
      return was;
    },
    beginResize: (kind, id, handle) => {
      usePlannerStore.getState().pushHistory();
      resizeRef.current = { kind, id, handle };
    },
    openDimension: (point, value, commit) => setDimEdit({ x: point.x - 24, y: point.y - 14, value, commit }),
    openMenu: (evt, selectFirst) => {
      evt.preventDefault();
      selectFirst();
      setMenu({ x: evt.clientX, y: evt.clientY });
    },
  };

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

  const onStageClick = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (e.target !== e.target.getStage()) return;
    if (didPan.current) {
      didPan.current = false;
      return;
    }
    const stage = stageRef.current;
    const world = worldPointer(stage);
    if (!world) return;
    const state = usePlannerStore.getState();
    // Items cancel bubbling, so a click that reaches the stage hit empty canvas.
    if (state.pendingFootprint) {
      state.placeFootprint(state.pendingFootprint.widthFt, state.pendingFootprint.heightFt, world.x, world.y, state.pendingFootprint.shape);
      return;
    }
    if (state.tool === "select" || state.tool === "pan") {
      if (state.placementCatalogId) state.placeCatalogAt(world.x, world.y);
      else state.select(null);
      return;
    }
    state.canvasClick(world.x, world.y);
  };

  const onMouseDown = (e: Konva.KonvaEventObject<MouseEvent>) => {
    const onEmpty = e.target === e.target.getStage();
    if (tool === "wall") {
      if (!onEmpty) {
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
    if (!pan && e.evt.button === 0 && onEmpty) {
      // On empty canvas a quick drag draws a marquee; holding still briefly turns it into a pan.
      const world = worldPointer(e.target.getStage());
      if (!world) return;
      grabRef.current = { clientX: e.evt.clientX, clientY: e.evt.clientY, sx: stagePos.x, sy: stagePos.y, worldX: world.x, worldY: world.y, mode: "pending" };
      if (grabTimer.current) window.clearTimeout(grabTimer.current);
      grabTimer.current = window.setTimeout(() => {
        const grab = grabRef.current;
        if (!grab || grab.mode !== "pending") return;
        grab.mode = "pan";
        panning.current = { x: grab.clientX, y: grab.clientY, sx: grab.sx, sy: grab.sy };
        stageRef.current?.container().style.setProperty("cursor", "grab");
      }, PAN_HOLD_MS);
      return;
    }
    if (!onEmpty && e.evt.button !== 1 && !spacePan.current) return;
    panning.current = { x: e.evt.clientX, y: e.evt.clientY, sx: stagePos.x, sy: stagePos.y };
  };

  const onMouseMove = (e: Konva.KonvaEventObject<MouseEvent>) => {
    const grab = grabRef.current;
    if (grab?.mode === "pending" && Math.hypot(e.evt.clientX - grab.clientX, e.evt.clientY - grab.clientY) > DRAG_START_PX) {
      if (grabTimer.current) window.clearTimeout(grabTimer.current);
      grab.mode = "marquee";
      marqueeRef.current = { x1: grab.worldX, y1: grab.worldY, x2: grab.worldX, y2: grab.worldY };
      setMarquee({ x: grab.worldX, y: grab.worldY, w: 0, h: 0 });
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
    if (tool === "wall" || !panning.current) return;
    const dx = e.evt.clientX - panning.current.x;
    const dy = e.evt.clientY - panning.current.y;
    if (Math.hypot(dx, dy) > 3) didPan.current = true;
    usePlannerStore.getState().setStageView(stageScale, { x: panning.current.sx + dx, y: panning.current.sy + dy });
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
      if (width < 4 && height < 4) {
        state.select(null);
      } else {
        didPan.current = true;
        state.selectMany(itemsInBox(state.activeFloor(), Math.min(box.x1, box.x2), Math.min(box.y1, box.y2), width, height));
      }
    }
    if (grabTimer.current) window.clearTimeout(grabTimer.current);
    grabRef.current = null;
    const container = stageRef.current?.container();
    if (container?.style.cursor === "grab") container.style.cursor = "";
    panning.current = null;
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#f4f6f8]">
      <div
        id={CANVAS_HOST_ID}
        ref={hostRef}
        className="h-full min-h-[480px] w-full"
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
          onMouseDown={onMouseDown}
          onMouseMove={onMouseMove}
          onMouseUp={onMouseUp}
          onClick={onStageClick}
          onTap={onStageClick}
          onContextMenu={(e) => {
            e.evt.preventDefault();
            if (e.target === e.target.getStage()) setMenu({ x: e.evt.clientX, y: e.evt.clientY });
          }}
        >
          {project.showGrid ? <GridLayer width={size.w} height={size.h} scale={stageScale} origin={stagePos} /> : <Layer listening={false} />}

          <Layer>
            {floor.rooms.map((room) => {
              const selected = isSelected("room", room.id);
              return (
                <ArchitecturalRoom
                  key={room.id}
                  room={room}
                  selected={selected}
                  handles={selected && solo}
                  unit={project.unit}
                  draggable={tool === "select"}
                  onSelect={(shift) => {
                    if (!callbacks.consumeDragClick()) callbacks.pick("room", room.id, shift);
                  }}
                  onDragStart={callbacks.markDrag}
                  onDragEnd={(x, y) => callbacks.dragGroup("room", room.id, x, y, room.x, room.y)}
                  onRotate={(degrees) => {
                    const state = usePlannerStore.getState();
                    state.pushHistory();
                    state.updateRoom(room.id, { rotation: degrees });
                  }}
                  onResizeStart={(handle) => callbacks.beginResize("room", room.id, handle)}
                  onEditDimension={(field, point) => {
                    usePlannerStore.getState().select({ kind: "room", id: room.id });
                    const sizePx = field === "width" ? room.width : room.height;
                    callbacks.openDimension(point, ftToDisplay(pxToFt(sizePx), project.unit), (feet) => {
                      usePlannerStore.getState().select({ kind: "room", id: room.id });
                      usePlannerStore.getState().setSelectionFeet(field, feet);
                    });
                  }}
                  onContextMenu={(evt) => callbacks.openMenu(evt, () => usePlannerStore.getState().select({ kind: "room", id: room.id }))}
                />
              );
            })}

            {floor.walls.map((wall) => (
              <WallItem
                key={wall.id}
                wall={wall}
                selected={isSelected("wall", wall.id)}
                solo={solo}
                tool={tool}
                unit={project.unit}
                snap={project.snapToGrid}
                cb={callbacks}
              />
            ))}

            {floor.openings.map((opening) => (
              <OpeningItem key={opening.id} opening={opening} selected={isSelected("opening", opening.id)} solo={solo} tool={tool} unit={project.unit} cb={callbacks} />
            ))}

            {floor.furniture.map((item) => (
              <FurnitureItem key={item.id} item={item} selected={isSelected("furniture", item.id)} solo={solo} tool={tool} unit={project.unit} cb={callbacks} />
            ))}

            {floor.measures.map((m) => (
              <MeasureItem key={m.id} line={m} unit={project.unit} selected={isSelected("measure", m.id)} cb={callbacks} />
            ))}

            {wallDraft && <Circle x={wallDraft.x1} y={wallDraft.y1} radius={6} fill="#f97316" listening={false} />}
            <Line ref={wallLineRef} stroke="#ea580c" strokeWidth={8} dash={[10, 6]} listening={false} visible={false} />
            <Rect ref={wallChipRef} fill="#ffffff" stroke="#1d4ed8" strokeWidth={1} cornerRadius={3} listening={false} visible={false} />
            <Text ref={wallLabelRef} fontSize={12} fontStyle="bold" fill="#1d4ed8" listening={false} visible={false} />
            {measureDraft && <Circle x={measureDraft.x1} y={measureDraft.y1} radius={6} fill="#7c3aed" listening={false} />}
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
        </Stage>
      </div>

      <Rulers width={size.w} height={size.h} scale={stageScale} origin={stagePos} />
      {project.showVastu && <CompassOverlay northAngle={project.northAngle} />}
      {dimEdit && <DimensionEditor key={`${dimEdit.x}-${dimEdit.y}`} edit={dimEdit} onClose={() => setDimEdit(null)} />}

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

      {menu && <ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)} />}

      <div className="pointer-events-none absolute bottom-3 left-8 z-20 rounded bg-white/90 px-2 py-1 text-[10px] text-slate-600 shadow">
        Two-finger swipe slides the page. Pinch to zoom. A quick drag selects a group.
      </div>
    </div>
  );
}

function MeasureItem({
  line,
  unit,
  selected,
  cb,
}: {
  line: { id: string; x1: number; y1: number; x2: number; y2: number };
  unit: "ft" | "m";
  selected: boolean;
  cb: ItemCallbacks;
}) {
  const color = selected ? "#ea580c" : "#7c3aed";
  return (
    <>
      <Line
        points={[line.x1, line.y1, line.x2, line.y2]}
        stroke={color}
        strokeWidth={2}
        dash={[8, 6]}
        hitStrokeWidth={14}
        onClick={(e) => {
          e.cancelBubble = true;
          cb.pick("measure", line.id, e.evt.shiftKey);
        }}
      />
      <Circle x={line.x1} y={line.y1} radius={4} fill={color} listening={false} />
      <Circle x={line.x2} y={line.y2} radius={4} fill={color} listening={false} />
      <Text
        x={(line.x1 + line.x2) / 2}
        y={(line.y1 + line.y2) / 2 - 14}
        text={lengthBetween(line.x1, line.y1, line.x2, line.y2, unit)}
        fontSize={12}
        fill="#5b21b6"
        listening={false}
      />
    </>
  );
}
