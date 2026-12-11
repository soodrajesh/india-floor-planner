import type Konva from "konva";
import { MAX_ZOOM, MIN_ZOOM } from "@/lib/constants";
import { usePlannerStore } from "@/lib/store/plannerStore";

/** DOM id of the element the Konva stage fills. Everything that maps screen to plan coordinates goes through here. */
export const CANVAS_HOST_ID = "canvas-host";

export function getCanvasHost(): HTMLElement | null {
  return typeof document === "undefined" ? null : document.getElementById(CANVAS_HOST_ID);
}

/** Plan coordinates under a screen point, or null when the point is outside the canvas. */
export function clientToWorld(clientX: number, clientY: number): { x: number; y: number } | null {
  const host = getCanvasHost();
  if (!host) return null;
  const rect = host.getBoundingClientRect();
  if (clientX < rect.left || clientY < rect.top || clientX > rect.right || clientY > rect.bottom) return null;
  const { stagePos, stageScale } = usePlannerStore.getState();
  return { x: (clientX - rect.left - stagePos.x) / stageScale, y: (clientY - rect.top - stagePos.y) / stageScale };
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
  const view = usePlannerStore.getState();
  const next = clampZoom(nextScale);
  const worldX = (anchorX - view.stagePos.x) / view.stageScale;
  const worldY = (anchorY - view.stagePos.y) / view.stageScale;
  view.setStageView(next, { x: anchorX - worldX * next, y: anchorY - worldY * next });
}

/** Zoom to `nextScale` about the centre of the canvas. */
export function zoomToScale(nextScale: number): void {
  const host = getCanvasHost();
  zoomAbout(nextScale, (host?.clientWidth ?? 800) / 2, (host?.clientHeight ?? 600) / 2);
}

export function zoomBy(factor: number): void {
  zoomToScale(usePlannerStore.getState().stageScale * factor);
}
