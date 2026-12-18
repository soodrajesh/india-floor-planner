"use client";

import { memo } from "react";
import { Circle, Group, Line, Rect, Text } from "react-konva";
import { usePlannerStore } from "@/lib/store/plannerStore";
import { lengthBetween } from "@/lib/units";
import type { MeasureLine, Tool, UnitSystem } from "@/lib/types";
import { nodeKey, type ItemCallbacks } from "./interaction";
import { useHandleSizes } from "./handleSize";

export const MeasureItem = memo(function MeasureItem({
  line,
  unit,
  selected,
  solo,
  tool,
  cb,
}: {
  line: MeasureLine;
  unit: UnitSystem;
  selected: boolean;
  solo: boolean;
  tool: Tool;
  cb: ItemCallbacks;
}) {
  const { radius } = useHandleSizes();
  const color = selected ? "#ea580c" : "#7c3aed";
  const label = lengthBetween(line.x1, line.y1, line.x2, line.y2, unit);
  const chipW = Math.max(40, label.length * 7.4 + 10);
  const mx = (line.x1 + line.x2) / 2;
  const my = (line.y1 + line.y2) / 2;
  const editable = selected && solo && tool === "select";

  return (
    <Group
      id={nodeKey("measure", line.id)}
      onPointerClick={(e) => {
        e.cancelBubble = true;
        cb.pick("measure", line.id, e.evt.shiftKey);
      }}
      onContextMenu={(e) => {
        e.cancelBubble = true;
        cb.openMenu(e.evt, () => usePlannerStore.getState().select({ kind: "measure", id: line.id }));
      }}
    >
      <Line points={[line.x1, line.y1, line.x2, line.y2]} stroke={color} strokeWidth={2} dash={[8, 6]} hitStrokeWidth={16} />
      <Rect x={mx - chipW / 2} y={my - 24} width={chipW} height={20} fill="#ffffff" stroke={color} strokeWidth={1} cornerRadius={3} listening={false} />
      <Text x={mx - chipW / 2 + 5} y={my - 20} text={label} fontSize={12} fontStyle="bold" fill={color} listening={false} />
      {(["start", "end"] as const).map((end) => (
        <Circle
          key={end}
          x={end === "start" ? line.x1 : line.x2}
          y={end === "start" ? line.y1 : line.y2}
          radius={editable ? radius * 0.9 : 4}
          fill={editable ? "#ffffff" : color}
          stroke={color}
          strokeWidth={2}
          draggable={editable}
          listening={editable}
          onPointerDown={(e) => {
            e.cancelBubble = true;
          }}
          onDragEnd={(e) => {
            e.cancelBubble = true;
            const state = usePlannerStore.getState();
            state.pushHistory();
            const p = state.measureEnd(e.target.x(), e.target.y());
            state.updateMeasure(line.id, end === "start" ? { x1: p.x, y1: p.y } : { x2: p.x, y2: p.y });
          }}
        />
      ))}
    </Group>
  );
});
