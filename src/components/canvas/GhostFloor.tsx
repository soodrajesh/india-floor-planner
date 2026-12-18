"use client";

import { memo } from "react";
import { Group, Line, Rect, Text } from "react-konva";
import type { FloorPlan } from "@/lib/types";

/** The floor underneath, drawn faint and not interactive, so what is drawn on this floor can be placed over it. */
export const GhostFloor = memo(function GhostFloor({ floor }: { floor: FloorPlan }) {
  return (
    <>
      {floor.rooms.map((r) => (
        <Group key={r.id} x={r.x + r.width / 2} y={r.y + r.height / 2} offsetX={r.width / 2} offsetY={r.height / 2} rotation={r.rotation} listening={false}>
          <Rect width={r.width} height={r.height} fill="#64748b" opacity={0.07} stroke="#64748b" strokeWidth={1.5} dash={[8, 5]} />
          <Text text={r.name} width={r.width} y={r.height / 2 - 6} align="center" fontSize={12} fill="#475569" opacity={0.7} />
        </Group>
      ))}
      {floor.walls.map((w) => (
        <Line key={w.id} points={[w.x1, w.y1, w.x2, w.y2]} stroke="#64748b" strokeWidth={Math.max(2, w.thickness)} opacity={0.3} listening={false} />
      ))}
    </>
  );
});
