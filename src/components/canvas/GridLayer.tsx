"use client";

import { memo } from "react";
import { Layer, Line } from "react-konva";
import { GRID_FT, PX_PER_FT } from "@/lib/constants";

const MAX_LINES = 500;
const MINOR = "#dde3ea";
const MAJOR = "#c5ced8";

/** Grid lines for the visible part of the page. Spacing doubles until lines are at least 8 screen px apart. */
export const GridLayer = memo(function GridLayer({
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
  if (width <= 0 || scale <= 0) return <Layer listening={false} />;
  let step = GRID_FT * PX_PER_FT;
  while (step * scale < 8) step *= 2;
  const x0 = Math.floor(-origin.x / scale / step) * step;
  const y0 = Math.floor(-origin.y / scale / step) * step;
  const x1 = Math.ceil((width - origin.x) / scale / step) * step;
  const y1 = Math.ceil((height - origin.y) / scale / step) * step;
  const major = step * 5;
  const isMajor = (v: number) => Math.abs(v / major - Math.round(v / major)) < 0.01;
  const lines: React.ReactNode[] = [];
  for (let x = x0, n = 0; x <= x1 + 0.5 && n < MAX_LINES; x += step, n++) {
    lines.push(
      <Line key={`v-${Math.round(x)}`} points={[x, y0, x, y1]} stroke={isMajor(x) ? MAJOR : MINOR} strokeWidth={1} strokeScaleEnabled={false} />,
    );
  }
  for (let y = y0, n = 0; y <= y1 + 0.5 && n < MAX_LINES; y += step, n++) {
    lines.push(
      <Line key={`h-${Math.round(y)}`} points={[x0, y, x1, y]} stroke={isMajor(y) ? MAJOR : MINOR} strokeWidth={1} strokeScaleEnabled={false} />,
    );
  }
  return <Layer listening={false}>{lines}</Layer>;
});
