"use client";

import { memo } from "react";
import { Circle, Group, Line, Rect, Text } from "react-konva";
import type Konva from "konva";
import { nearestWallPoint } from "@/lib/geometry/walls";
import { usePlannerStore } from "@/lib/store/plannerStore";
import { lengthBetween, snapPx } from "@/lib/units";
import type { Tool, UnitSystem, Wall } from "@/lib/types";
import { nodeKey, type ItemCallbacks } from "./interaction";
import { useHandleSizes } from "./handleSize";

const NON_DRAG = new Set(["wall-end", "dim-chip"]);

function setCursor(e: Konva.KonvaEventObject<MouseEvent>, cursor: string) {
  const stage = e.target.getStage();
  if (stage) stage.container().style.cursor = cursor;
}

export const WallItem = memo(function WallItem({
  wall,
  selected,
  solo,
  tool,
  unit,
  snap,
  dims,
  cb,
}: {
  wall: Wall;
  selected: boolean;
  solo: boolean;
  tool: Tool;
  unit: UnitSystem;
  snap: boolean;
  dims: boolean;
  cb: ItemCallbacks;
}) {
  const { radius } = useHandleSizes();
  const label = lengthBetween(wall.x1, wall.y1, wall.x2, wall.y2, unit);
  const midX = (wall.x1 + wall.x2) / 2;
  const midY = (wall.y1 + wall.y2) / 2;
  const horizontal = Math.abs(wall.x2 - wall.x1) >= Math.abs(wall.y2 - wall.y1);
  const chipW = Math.max(42, label.length * 7.4 + 10);
  const chipX = horizontal ? midX - chipW / 2 : midX + 10;
  const chipY = horizontal ? midY - 26 : midY - 9;
  const editable = (tool === "select" || tool === "wall") && !wall.locked;

  return (
    <Group
      draggable={editable}
      id={nodeKey("wall", wall.id)}
      onDragMove={(e) => {
        if (e.target === e.currentTarget) cb.dragMove(e.currentTarget);
      }}
      dragDistance={3}
      onDragStart={(e) => {
        if (NON_DRAG.has(e.target.name())) e.currentTarget.stopDrag();
        else cb.markDrag("wall", wall.id, e.currentTarget);
      }}
      onDragEnd={(e) => {
        if (NON_DRAG.has(e.target.name())) return;
        cb.endGroupDrag();
        const node = e.currentTarget;
        const dx = snapPx(node.x(), snap);
        const dy = snapPx(node.y(), snap);
        node.position({ x: 0, y: 0 });
        cb.dragGroup("wall", wall.id, wall.x1 + dx, wall.y1 + dy, wall.x1, wall.y1);
      }}
      onPointerClick={(e) => {
        e.cancelBubble = true;
        if (cb.consumeDragClick()) return;
        cb.pick("wall", wall.id, e.evt.shiftKey);
      }}
      onContextMenu={(e) => {
        e.cancelBubble = true;
        cb.openMenu(e.evt, () => usePlannerStore.getState().select({ kind: "wall", id: wall.id }));
      }}
    >
      <Line
        points={[wall.x1, wall.y1, wall.x2, wall.y2]}
        stroke={selected ? "#ea580c" : "#111827"}
        strokeWidth={Math.max(wall.thickness, 8)}
        lineCap="square"
        hitStrokeWidth={18}
        onMouseEnter={(e) => tool === "select" && setCursor(e, "move")}
        onMouseLeave={(e) => setCursor(e, "")}
      />
      {dims && (
      <Rect
        x={chipX}
        y={chipY}
        width={chipW}
        height={20}
        fill="#ffffff"
        stroke="#1d4ed8"
        strokeWidth={1}
        cornerRadius={3}
        name="dim-chip"
        onMouseEnter={(e) => setCursor(e, "text")}
        onMouseLeave={(e) => setCursor(e, "")}
        onPointerClick={(e) => {
          e.cancelBubble = true;
          usePlannerStore.getState().select({ kind: "wall", id: wall.id });
          const pos = e.target.getStage()?.getPointerPosition();
          if (!pos) return;
          cb.openDimension(pos, label, (feet) => {
            usePlannerStore.getState().select({ kind: "wall", id: wall.id });
            usePlannerStore.getState().setSelectionFeet("length", feet);
          });
        }}
      />
      )}
      {dims && <Text x={chipX + 5} y={chipY + 4} text={label} fontSize={12} fontStyle="bold" fill="#1d4ed8" listening={false} />}
      {selected &&
        solo &&
        editable &&
        (["start", "end"] as const).map((end) => (
          <Circle
            key={end}
            name="wall-end"
            x={end === "start" ? wall.x1 : wall.x2}
            y={end === "start" ? wall.y1 : wall.y2}
            radius={radius * 0.9}
            fill="#ffffff"
            stroke="#ea580c"
            strokeWidth={2}
            draggable
            onPointerDown={(e) => {
              e.cancelBubble = true;
              e.target.getParent()?.stopDrag();
            }}
            onDragMove={(e) => {
              e.cancelBubble = true;
              const line = e.target.getParent()?.findOne("Line") as Konva.Line | undefined;
              const px = e.target.x();
              const py = e.target.y();
              line?.points(end === "start" ? [px, py, wall.x2, wall.y2] : [wall.x1, wall.y1, px, py]);
            }}
            onDragEnd={(e) => {
              e.cancelBubble = true;
              const state = usePlannerStore.getState();
              const others = state.activeFloor().walls.filter((item) => item.id !== wall.id);
              const joined = nearestWallPoint(
                snapPx(e.target.x(), state.project.snapToGrid),
                snapPx(e.target.y(), state.project.snapToGrid),
                others,
              );
              state.pushHistory();
              state.updateWall(wall.id, end === "start" ? { x1: joined.x, y1: joined.y } : { x2: joined.x, y2: joined.y });
            }}
          />
        ))}
    </Group>
  );
});
