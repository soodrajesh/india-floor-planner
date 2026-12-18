"use client";

import { memo, useMemo } from "react";
import { Line } from "react-konva";
import { controlLines } from "@/lib/electrical/lines";
import type { FloorPlan } from "@/lib/types";

/** Dotted switch-to-light arcs. Not interactive, so they never get in the way of selecting a point. */
export const WiringLines = memo(function WiringLines({ floor }: { floor: FloorPlan }) {
  const lines = useMemo(() => controlLines(floor), [floor]);
  return (
    <>
      {lines.map((l, i) => (
        <Line key={i} points={l.points} tension={0.5} stroke="#b91c1c" strokeWidth={0.8} opacity={0.65} dash={[3, 3]} listening={false} />
      ))}
    </>
  );
});
