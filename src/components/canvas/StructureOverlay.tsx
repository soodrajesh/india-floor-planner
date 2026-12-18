"use client";

import { memo, useMemo } from "react";
import { Line, Rect } from "react-konva";
import { PX_PER_FT } from "@/lib/constants";
import { MM_PER_FT, structureLayout } from "@/lib/structure/layout";
import type { Project } from "@/lib/types";

/** Indicative columns (dark squares) and beams (dashed orange) for the floor being drawn. Not interactive. */
export const StructureOverlay = memo(function StructureOverlay({ project, floorId }: { project: Pick<Project, "floors">; floorId: string }) {
  const layout = useMemo(() => structureLayout(project), [project]);
  const index = [...project.floors].sort((a, b) => a.level - b.level).findIndex((f) => f.id === floorId);
  if (index < 0) return null;
  return (
    <>
      {layout.beams
        .filter((b) => b.floor === index)
        .map((b, i) => (
          <Line key={`b${i}`} points={[b.a.x * PX_PER_FT, b.a.y * PX_PER_FT, b.b.x * PX_PER_FT, b.b.y * PX_PER_FT]} stroke="#d97706" strokeWidth={2.2} dash={[7, 4]} opacity={0.85} listening={false} />
        ))}
      {layout.columns
        .filter((c) => c.floor === index)
        .map((c, i) => {
          const w = (c.wMM / MM_PER_FT) * PX_PER_FT;
          const d = (c.dMM / MM_PER_FT) * PX_PER_FT;
          return <Rect key={`c${i}`} x={c.x * PX_PER_FT} y={c.y * PX_PER_FT} width={w} height={d} offsetX={w / 2} offsetY={d / 2} rotation={layout.angle} fill={c.overhang ? "#dc2626" : "#1f2937"} stroke="#ffffff" strokeWidth={1} listening={false} />;
        })}
    </>
  );
});
