import { PX_PER_FT } from "@/lib/constants";
import { pointInRoom } from "@/lib/electrical/inventory";
import { rotatePoint, type Point } from "@/lib/geometry/transform";
import type { Room } from "@/lib/types";

/**
 * Roofs are built on a 1 ft grid in the plan's own axes: the rotation most rooms share, so a plan turned by 90° or any
 * other angle still gets a roof aligned to its walls. Rooms stay in plan pixels; cells are CELL feet square.
 */
export const CELL = 0.5;

export interface Frame {
  /** Degrees. Frame x/z axes run along the walls of the biggest room. */
  theta: number;
  /** Frame coordinates, in feet, of the grid's first cell corner. */
  ox: number;
  oz: number;
  cols: number;
  rows: number;
}

export interface Rect {
  c0: number;
  r0: number;
  /** Exclusive end cell. */
  c1: number;
  r1: number;
}

export type Side = "north" | "south" | "west" | "east";

export const toWorldFt = (frame: Pick<Frame, "theta">, x: number, z: number): Point => rotatePoint({ x, y: z }, { x: 0, y: 0 }, frame.theta);

export function dominantAngle(rooms: Room[]): number {
  const biggest = [...rooms].sort((a, b) => b.width * b.height - a.width * a.height)[0];
  return biggest ? ((biggest.rotation % 90) + 90) % 90 : 0;
}

export function makeFrame(rooms: Room[], theta: number): Frame {
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (const r of rooms) {
    const c = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    for (const p of [
      { x: r.x, y: r.y },
      { x: r.x + r.width, y: r.y },
      { x: r.x + r.width, y: r.y + r.height },
      { x: r.x, y: r.y + r.height },
    ]) {
      const f = rotatePoint(rotatePoint(p, c, r.rotation), { x: 0, y: 0 }, -theta);
      minX = Math.min(minX, f.x / PX_PER_FT);
      maxX = Math.max(maxX, f.x / PX_PER_FT);
      minZ = Math.min(minZ, f.y / PX_PER_FT);
      maxZ = Math.max(maxZ, f.y / PX_PER_FT);
    }
  }
  if (!Number.isFinite(minX)) return { theta, ox: 0, oz: 0, cols: 0, rows: 0 };
  const ox = Math.floor(minX / CELL) * CELL - CELL;
  const oz = Math.floor(minZ / CELL) * CELL - CELL;
  return { theta, ox, oz, cols: Math.ceil((maxX - ox) / CELL) + 1, rows: Math.ceil((maxZ - oz) / CELL) + 1 };
}

/** Which grid cells a set of rooms covers (cell centre inside a room). */
export function rasterize(rooms: Room[], frame: Frame): Uint8Array {
  const cells = new Uint8Array(frame.cols * frame.rows);
  for (let r = 0; r < frame.rows; r++) {
    for (let c = 0; c < frame.cols; c++) {
      const w = toWorldFt(frame, frame.ox + (c + 0.5) * CELL, frame.oz + (r + 0.5) * CELL);
      const p = { x: w.x * PX_PER_FT, y: w.y * PX_PER_FT };
      if (rooms.some((room) => pointInRoom(room, p))) cells[r * frame.cols + c] = 1;
    }
  }
  return cells;
}

export const cellAt = (cells: Uint8Array, frame: Frame, c: number, r: number): boolean => c >= 0 && r >= 0 && c < frame.cols && r < frame.rows && cells[r * frame.cols + c] === 1;

/** Cover the filled cells with non-overlapping rectangles, widest first. Exact: every filled cell is in exactly one rectangle. */
export function decompose(cells: Uint8Array, frame: Frame): Rect[] {
  const taken = new Uint8Array(cells.length);
  const free = (c: number, r: number) => cellAt(cells, frame, c, r) && !taken[r * frame.cols + c];
  const rects: Rect[] = [];
  for (let r = 0; r < frame.rows; r++) {
    for (let c = 0; c < frame.cols; c++) {
      if (!free(c, r)) continue;
      let c1 = c;
      while (free(c1, r)) c1++;
      let r1 = r + 1;
      const rowFree = () => {
        for (let x = c; x < c1; x++) if (!free(x, r1)) return false;
        return true;
      };
      while (r1 < frame.rows && rowFree()) r1++;
      for (let y = r; y < r1; y++) for (let x = c; x < c1; x++) taken[y * frame.cols + x] = 1;
      rects.push({ c0: c, r0: r, c1, r1 });
    }
  }
  return rects;
}

/** Cells just outside one side of a rectangle, as [start, end) runs along that side where `outside(cell)` holds. */
export function sideRuns(rect: Rect, side: Side, outside: (c: number, r: number) => boolean): Array<[number, number]> {
  const horizontal = side === "north" || side === "south";
  const from = horizontal ? rect.c0 : rect.r0;
  const to = horizontal ? rect.c1 : rect.r1;
  const runs: Array<[number, number]> = [];
  let start = -1;
  for (let i = from; i < to; i++) {
    const c = horizontal ? i : side === "west" ? rect.c0 - 1 : rect.c1;
    const r = horizontal ? (side === "north" ? rect.r0 - 1 : rect.r1) : i;
    if (outside(c, r)) {
      if (start < 0) start = i;
    } else if (start >= 0) {
      runs.push([start, i]);
      start = -1;
    }
  }
  if (start >= 0) runs.push([start, to]);
  return runs;
}
