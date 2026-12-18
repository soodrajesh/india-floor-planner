"use client";

import { Circle, Line } from "react-konva";
import { useHandleSizes } from "./handleSize";

/** Blue handle above a symbol. Dragging it spins the parent group around its center. */
export function RotateKnob({
  width,
  onCommit,
}: {
  width: number;
  onCommit: (degrees: number) => void;
}) {
  const { radius, reach } = useHandleSizes();
  return (
    <>
      <Line points={[width / 2, 0, width / 2, -(reach - radius)]} stroke="#2563eb" strokeWidth={1} listening={false} />
      <Circle
        x={width / 2}
        y={-reach}
        radius={radius}
        name="rotate-handle"
        fill="#2563eb"
        stroke="#ffffff"
        strokeWidth={2}
        draggable
        onPointerDown={(e) => {
          e.cancelBubble = true;
        }}
        onDragStart={(e) => {
          e.cancelBubble = true;
        }}
        onDragMove={(e) => {
          e.cancelBubble = true;
          const stage = e.target.getStage();
          const parent = e.target.getParent();
          const pointer = stage?.getPointerPosition();
          if (!stage || !parent || !pointer) return;
          const world = stage.getAbsoluteTransform().copy().invert().point(pointer);
          let deg = (Math.atan2(world.y - parent.y(), world.x - parent.x()) * 180) / Math.PI + 90;
          if (e.evt.shiftKey) deg = Math.round(deg / 15) * 15;
          parent.rotation(((deg % 360) + 360) % 360);
          e.target.position({ x: width / 2, y: -reach });
        }}
        onDragEnd={(e) => {
          e.cancelBubble = true;
          const parent = e.target.getParent();
          const deg = (((parent?.rotation() ?? 0) % 360) + 360) % 360;
          e.target.position({ x: width / 2, y: -reach });
          onCommit(deg);
        }}
      />
    </>
  );
}
