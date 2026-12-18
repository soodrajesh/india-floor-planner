"use client";

import { useRef } from "react";
import { Circle, Group, Line, Rect, Text } from "react-konva";
import type Konva from "konva";
import { usePlannerStore } from "@/lib/store/plannerStore";
import type { Bounds } from "@/lib/geometry/transform";
import { worldPointer } from "./viewport";
import { useHandleSizes } from "./handleSize";


/** Dashed frame around a multi-selection with one knob that turns the whole group. Shift snaps to 15°. */
export function GroupSelection({ bounds }: { bounds: Bounds }) {
  const { radius, reach } = useHandleSizes();
  const labelRef = useRef<Konva.Text>(null);
  const guideRef = useRef<Konva.Line>(null);
  const cx = bounds.x + bounds.width / 2;
  const cy = bounds.y + bounds.height / 2;
  const knobY = bounds.y - reach - 8;

  const angleFor = (e: Konva.KonvaEventObject<DragEvent>) => {
    const world = worldPointer(e.target.getStage());
    if (!world) return 0;
    let deg = (Math.atan2(world.y - cy, world.x - cx) * 180) / Math.PI + 90;
    deg = e.evt.shiftKey ? Math.round(deg / 15) * 15 : Math.round(deg);
    return ((deg + 540) % 360) - 180;
  };

  return (
    <Group>
      <Rect
        x={bounds.x - 6}
        y={bounds.y - 6}
        width={bounds.width + 12}
        height={bounds.height + 12}
        stroke="#2563eb"
        strokeWidth={1.5}
        dash={[6, 4]}
        strokeScaleEnabled={false}
        listening={false}
      />
      <Line points={[cx, bounds.y - 6, cx, knobY]} stroke="#2563eb" strokeWidth={1} listening={false} />
      <Line ref={guideRef} points={[cx, cy, cx, cy]} stroke="#2563eb" strokeWidth={1} dash={[4, 3]} listening={false} visible={false} />
      <Text ref={labelRef} x={cx + 14} y={knobY - 8} text="" fontSize={12} fontStyle="bold" fill="#1d4ed8" listening={false} visible={false} />
      <Circle
        x={cx}
        y={knobY}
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
          const deg = angleFor(e);
          const world = worldPointer(e.target.getStage());
          guideRef.current?.points([cx, cy, world?.x ?? cx, world?.y ?? cy]);
          guideRef.current?.visible(true);
          labelRef.current?.text(`${deg}°`);
          labelRef.current?.position({ x: (world?.x ?? cx) + 14, y: (world?.y ?? cy) - 8 });
          labelRef.current?.visible(true);
          e.target.position({ x: cx, y: knobY });
        }}
        onDragEnd={(e) => {
          e.cancelBubble = true;
          const deg = angleFor(e);
          e.target.position({ x: cx, y: knobY });
          guideRef.current?.visible(false);
          labelRef.current?.visible(false);
          if (deg) usePlannerStore.getState().rotateSelection(deg);
        }}
      />
    </Group>
  );
}
