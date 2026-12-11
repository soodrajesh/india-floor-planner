import type Konva from "konva";
import { usePlannerStore } from "@/lib/store/plannerStore";

let stage: Konva.Stage | null = null;

export function registerStage(next: Konva.Stage | null): void {
  stage = next;
}

export function getStage(): Konva.Stage | null {
  return stage;
}

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/**
 * Render the whole plan to a PNG on a white background and return it as a blob.
 * Zooms to fit first so nothing is cropped, then restores the user's view.
 */
export async function renderPlanPng(): Promise<Blob | null> {
  if (!stage) return null;
  const { stageScale, stagePos, requestFitToPlan, setStageView } = usePlannerStore.getState();
  requestFitToPlan();
  await nextFrame();
  await nextFrame();
  try {
    const source = stage.toCanvas({ pixelRatio: 2 }) as HTMLCanvasElement;
    const out = document.createElement("canvas");
    out.width = source.width;
    out.height = source.height;
    const ctx = out.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(source, 0, 0);
    return await new Promise<Blob | null>((resolve) => out.toBlob(resolve, "image/png"));
  } finally {
    setStageView(stageScale, stagePos);
  }
}
