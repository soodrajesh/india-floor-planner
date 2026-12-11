"use client";

import { memo } from "react";
import { Layer, Shape } from "react-konva";
import { GRID_FT, PX_PER_FT } from "@/lib/constants";

const MAX_LINES = 600;
const MINOR = "#dde3ea";
const MAJOR = "#c5ced8";

/**
 * Grid for the visible part of the page, drawn as two paths in a single shape.
 * Spacing doubles until lines are at least 8 screen px apart.
 */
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
  return (
    <Layer listening={false}>
      <Shape
        listening={false}
        sceneFunc={(ctx) => {
          if (width <= 0 || scale <= 0) return;
          let step = GRID_FT * PX_PER_FT;
          while (step * scale < 8) step *= 2;
          const x0 = Math.floor(-origin.x / scale / step) * step;
          const y0 = Math.floor(-origin.y / scale / step) * step;
          const x1 = Math.ceil((width - origin.x) / scale / step) * step;
          const y1 = Math.ceil((height - origin.y) / scale / step) * step;
          const major = step * 5;
          const isMajor = (v: number) => Math.abs(v / major - Math.round(v / major)) < 0.01;
          const c = ctx._context;
          c.lineWidth = 1 / scale;
          for (const [color, wantMajor] of [[MINOR, false], [MAJOR, true]] as const) {
            c.strokeStyle = color;
            c.beginPath();
            for (let x = x0, n = 0; x <= x1 + 0.5 && n < MAX_LINES; x += step, n++) {
              if (isMajor(x) !== wantMajor) continue;
              c.moveTo(x, y0);
              c.lineTo(x, y1);
            }
            for (let y = y0, n = 0; y <= y1 + 0.5 && n < MAX_LINES; y += step, n++) {
              if (isMajor(y) !== wantMajor) continue;
              c.moveTo(x0, y);
              c.lineTo(x1, y);
            }
            c.stroke();
          }
        }}
      />
    </Layer>
  );
});
