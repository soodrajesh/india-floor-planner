import { PX_PER_FT, GRID_FT } from "./constants";
import type { UnitSystem } from "./types";

const FT_TO_M = 0.3048;

export function ftToPx(ft: number): number {
  return ft * PX_PER_FT;
}

export function pxToFt(px: number): number {
  return px / PX_PER_FT;
}

export function ftToDisplay(ft: number, unit: UnitSystem): string {
  if (unit === "ft") {
    const whole = Math.floor(ft);
    const inches = Math.round((ft - whole) * 12);
    if (inches === 0) return `${whole}′`;
    if (inches === 12) return `${whole + 1}′`;
    return `${whole}′ ${inches}″`;
  }
  const m = ft * FT_TO_M;
  return `${m.toFixed(2)} m`;
}

export function areaFtToDisplay(sqFt: number, unit: UnitSystem): string {
  if (unit === "ft") {
    return `${sqFt.toFixed(0)} sq ft`;
  }
  const sqM = sqFt * FT_TO_M * FT_TO_M;
  return `${sqM.toFixed(1)} sq m`;
}

export function snapPx(value: number, snap: boolean): number {
  if (!snap) return value;
  const gridPx = ftToPx(GRID_FT);
  return Math.round(value / gridPx) * gridPx;
}

/** Accepts 12, 12', 12' 6", 12 ft 6 in, or metres when unit is m. */
export function parseLengthToFt(raw: string, unit: UnitSystem): number | null {
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  if (unit === "m" || /m$/.test(s)) {
    const n = parseFloat(s.replace(/m/g, ""));
    return Number.isFinite(n) && n > 0 ? n / FT_TO_M : null;
  }
  const match = s.match(
    /^(\d+(?:\.\d+)?)\s*(?:'|′|ft|feet)?\s*(?:(\d+(?:\.\d+)?)\s*(?:"|″|in|inch|inches)?)?$/,
  );
  if (!match) return null;
  const feet = parseFloat(match[1]);
  const inches = match[2] ? parseFloat(match[2]) : 0;
  const total = feet + inches / 12;
  return Number.isFinite(total) && total > 0 ? total : null;
}

export function lengthBetween(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  unit: UnitSystem,
): string {
  const ft = Math.hypot(x2 - x1, y2 - y1) / PX_PER_FT;
  return ftToDisplay(ft, unit);
}