"use client";

import { Rect } from "react-konva";
import type { HandleId } from "@/lib/geometry/resizeHandle";
import { useHandleSizes } from "./handleSize";

const HANDLES: Array<[HandleId, number, number]> = [
  ["nw", 0, 0],
  ["n", 0.5, 0],
  ["ne", 1, 0],
  ["e", 1, 0.5],
  ["se", 1, 1],
  ["s", 0.5, 1],
  ["sw", 0, 1],
  ["w", 0, 0.5],
];

/** Black growth handles. Side handles stretch one axis; corners stretch both. */
export function GrowHandles({
  width,
  height,
  edgesOnly = false,
  onStart,
}: {
  width: number;
  height: number;
  edgesOnly?: boolean;
  onStart: (handle: HandleId) => void;
}) {
  const { size } = useHandleSizes();
  return (
    <>
      {HANDLES.filter(([id]) => !edgesOnly || id === "e" || id === "w").map(([id, ux, uy]) => (
        <Rect
          key={id}
          name="grow-handle"
          x={width * ux - size / 2}
          y={height * uy - size / 2}
          width={size}
          height={size}
          fill="#111827"
          stroke="#ffffff"
          strokeWidth={1}
          onPointerDown={(e) => {
            e.cancelBubble = true;
            onStart(id);
          }}
        />
      ))}
    </>
  );
}
