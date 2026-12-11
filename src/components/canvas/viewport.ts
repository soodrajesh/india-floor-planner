import type Konva from "konva";
import { MAX_ZOOM, MIN_ZOOM } from "@/lib/constants";
import { usePlannerStore } from "@/lib/store/plannerStore";
import { getStage } from "./stageRegistry";

/** DOM id of the element the Konva stage fills. Everything that maps screen to plan coordinates goes through here. */
export const CANVAS_HOST_ID = "canvas-host";

export function getCanvasHost(): HTMLElement | null {
  return typeof document === "undefined" ? null : document.getElementById(CANVAS_HOST_ID);
}

// ---- live view ----
// Zoom and pan are applied straight to the Konva stage so a gesture never waits on React.
// The store is updated once per animation frame, which is what the rulers, grid and slider follow.

interface View {
  scale: number;
  pos: { x: number; y: number };
}

let pending: View | null = null;
let frame = 0;
let restoreHits: ReturnType<typeof setTimeout> | null = null;

/** The newest view, including changes not yet committed to the store. */
export function currentView(): View {
  if (pending) return pending;
  const { stageScale, stagePos } = usePlannerStore.getState();
  return { scale: stageScale, pos: stagePos };
}

/** Apply a view immediately and commit it to the store on the next frame. */
export function setViewLive(scale: number, pos: { x: number; y: number }): void {
  pending = { scale, pos };
  const stage = getStage();
  if (stage) {
    stage.scale({ x: scale, y: scale });
    stage.position(pos);
    stage.batchDraw();
  }
  if (!frame) {
    frame = requestAnimationFrame(() => {
      frame = 0;
      const view = pending;
      pending = null;
      if (view) usePlannerStore.getState().setStageView(view.scale, view.pos);
    });
  }
}

/** Skip hit-testing while the view is moving; restore it shortly after the gesture stops. */
export function suspendHitsWhileMoving(): void {
  const stage = getStage();
  if (!stage) return;
  stage.listening(false);
  if (restoreHits) clearTimeout(restoreHits);
  restoreHits = setTimeout(() => {
    getStage()?.listening(true);
    restoreHits = null;
  }, 140);
}

/** Plan coordinates under a screen point, or null when the point is outside the canvas. */
export function clientToWorld(clientX: number, clientY: number): { x: number; y: number } | null {
  const host = getCanvasHost();
  if (!host) return null;
  const rect = host.getBoundingClientRect();
  if (clientX < rect.left || clientY < rect.top || clientX > rect.right || clientY > rect.bottom) return null;
  const { scale, pos } = currentView();
  return { x: (clientX - rect.left - pos.x) / scale, y: (clientY - rect.top - pos.y) / scale };
}

/** Plan coordinates under the stage pointer. */
export function worldPointer(stage: Konva.Stage | null | undefined): { x: number; y: number } | null {
  const ptr = stage?.getPointerPosition();
  if (!stage || !ptr) return null;
  return { x: (ptr.x - stage.x()) / stage.scaleX(), y: (ptr.y - stage.y()) / stage.scaleY() };
}

export function clampZoom(scale: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, scale));
}

/** Zoom to `nextScale`, keeping the plan point under (anchorX, anchorY) fixed on screen. */
export function zoomAbout(nextScale: number, anchorX: number, anchorY: number): void {
  const { scale, pos } = currentView();
  const next = clampZoom(nextScale);
  const worldX = (anchorX - pos.x) / scale;
  const worldY = (anchorY - pos.y) / scale;
  setViewLive(next, { x: anchorX - worldX * next, y: anchorY - worldY * next });
}

/** Zoom to `nextScale` about the centre of the canvas. */
export function zoomToScale(nextScale: number): void {
  const host = getCanvasHost();
  zoomAbout(nextScale, (host?.clientWidth ?? 800) / 2, (host?.clientHeight ?? 600) / 2);
}

export function zoomBy(factor: number): void {
  zoomToScale(currentView().scale * factor);
}

// ---- last pointer ----
// Paste lands where the user last pointed or clicked on the page.

let lastPointer: { x: number; y: number } | null = null;

export function rememberPointer(world: { x: number; y: number }): void {
  lastPointer = world;
}

/** Paste the clipboard at the last pointer position (plan coordinates), or beside the originals if there is none. */
export function pasteAtPointer(at: { x: number; y: number } | null = lastPointer): void {
  usePlannerStore.getState().pasteClipboard(at ?? undefined);
}
