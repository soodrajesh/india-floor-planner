import { MIN_BOX_PX as MIN } from "@/lib/constants";

export type HandleId = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

export interface OrientedBox {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
}


/** Resize from the opposite edge, the way SmartDraw growth handles work. Shift keeps the current proportion. */
export function resizeFromHandle(
  box: OrientedBox,
  handle: HandleId,
  pointer: { x: number; y: number },
  shift: boolean,
): OrientedBox {
  const rad = (box.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const dx = pointer.x - cx;
  const dy = pointer.y - cy;
  const lx = dx * cos + dy * sin;
  const ly = -dx * sin + dy * cos;

  let left = -box.width / 2;
  let right = box.width / 2;
  let top = -box.height / 2;
  let bottom = box.height / 2;

  if (handle.includes("e")) right = Math.max(left + MIN, lx);
  if (handle.includes("w")) left = Math.min(right - MIN, lx);
  if (handle.includes("s")) bottom = Math.max(top + MIN, ly);
  if (handle.includes("n")) top = Math.min(bottom - MIN, ly);

  if (shift && box.height > 0) {
    const aspect = box.width / box.height;
    const widthLed = handle === "e" || handle === "w" || Math.abs(right - left - box.width) >= Math.abs(bottom - top - box.height);
    if (widthLed) {
      const nh = (right - left) / aspect;
      if (handle.includes("n")) top = bottom - nh;
      else if (handle.includes("s")) bottom = top + nh;
      else {
        const mid = (top + bottom) / 2;
        top = mid - nh / 2;
        bottom = mid + nh / 2;
      }
    } else {
      const nw = (bottom - top) * aspect;
      if (handle.includes("w")) left = right - nw;
      else if (handle.includes("e")) right = left + nw;
      else {
        const mid = (left + right) / 2;
        left = mid - nw / 2;
        right = mid + nw / 2;
      }
    }
  }

  const width = Math.max(MIN, right - left);
  const height = Math.max(MIN, bottom - top);
  const localCx = (left + right) / 2;
  const localCy = (top + bottom) / 2;
  const ncx = cx + localCx * cos - localCy * sin;
  const ncy = cy + localCx * sin + localCy * cos;
  return { x: ncx - width / 2, y: ncy - height / 2, width, height, rotation: box.rotation };
}
