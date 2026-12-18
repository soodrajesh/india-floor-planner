"use client";

import { Group, Line, Rect, Text } from "react-konva";
import type Konva from "konva";
import { usePlannerStore } from "@/lib/store/plannerStore";
import { worldPointer } from "@/components/canvas/viewport";
import { ftToDisplay, pxToFt } from "@/lib/units";
import { RotateKnob } from "@/components/canvas/RotateKnob";
import { GrowHandles } from "@/components/canvas/GrowHandles";
import { HANDLE_NAMES } from "@/components/canvas/interaction";
import type { HandleId } from "@/lib/geometry/resizeHandle";
import type { Room, RoomSide, UnitSystem } from "@/lib/types";

const WALL = 8;
const EDGES: [RoomSide, (w: number, h: number) => [number, number, number, number]][] = [
  ["top", (w) => [0, 0, w, 0]],
  ["right", (w, h) => [w, 0, w, h]],
  ["bottom", (w, h) => [0, h, w, h]],
  ["left", (_w, h) => [0, 0, 0, h]],
];

export function ArchitecturalRoom({
  room,
  selected,
  handles = selected,
  unit,
  draggable,
  onSelect,
  nodeId,
  showDims = true,
  locked,
  onDragStart,
  onDragMove,
  onDragEnd,
  onRotate,
  onResizeStart,
  onEditDimension,
  onContextMenu,
}: {
  room: Room;
  selected: boolean;
  handles?: boolean;
  unit: UnitSystem;
  draggable: boolean;
  onSelect: (shift: boolean) => void;
  nodeId?: string;
  showDims?: boolean;
  locked?: boolean;
  onDragStart?: (node: Konva.Node) => void;
  onDragMove?: (node: Konva.Node) => void;
  onDragEnd: (x: number, y: number) => void;
  onRotate: (degrees: number) => void;
  onResizeStart: (handle: HandleId) => void;
  onEditDimension?: (field: "width" | "height", point: { x: number; y: number }) => void;
  onContextMenu?: (evt: MouseEvent) => void;
}) {
  const wLabel = ftToDisplay(pxToFt(room.width), unit);
  const hLabel = ftToDisplay(pxToFt(room.height), unit);
  const open = room.openSides ?? [];
  const edge = selected ? "#2563eb" : "#111827";

  return (
    <Group
      x={room.x + room.width / 2}
      y={room.y + room.height / 2}
      offsetX={room.width / 2}
      offsetY={room.height / 2}
      rotation={room.rotation}
      id={nodeId}
      draggable={draggable}
      dragDistance={4}
      onDragMove={(e) => {
        if (!HANDLE_NAMES.has(e.target.name())) onDragMove?.(e.currentTarget);
      }}
      onDragStart={(e) => {
        const name = e.target.name();
        if (name === "grow-handle" || name === "rotate-handle") e.currentTarget.stopDrag();
        else onDragStart?.(e.currentTarget);
      }}
      onPointerClick={(e) => {
        e.cancelBubble = true;
        const world = worldPointer(e.target.getStage());
        if (world && usePlannerStore.getState().consumeAt(world.x, world.y)) return;
        onSelect(e.evt.shiftKey);
      }}
      onDragEnd={(e) => {
        const name = e.target.name();
        if (name === "grow-handle" || name === "rotate-handle") return;
        const node = e.currentTarget;
        onDragEnd(node.x() - room.width / 2, node.y() - room.height / 2);
      }}
      onContextMenu={(e) => {
        e.cancelBubble = true;
        onContextMenu?.(e.evt);
      }}
    >
      <Group
        x={room.width / 2}
        y={room.height / 2}
        offsetX={room.width / 2}
        offsetY={room.height / 2}
        scaleX={room.flipX ? -1 : 1}
        scaleY={room.flipY ? -1 : 1}
      >
      <Rect
        id={`room-${room.id}`}
        width={room.width}
        height={room.height}
        fill={room.fill ?? "#ffffff"}
        stroke={open.length ? undefined : edge}
        strokeWidth={open.length ? 0 : WALL}
      />
      {open.length > 0 &&
        EDGES.map(([side, pts]) => {
          const [x1, y1, x2, y2] = pts(room.width, room.height);
          const isOpen = open.includes(side);
          if (isOpen && !selected) return null;
          return (
            <Line
              key={side}
              points={[x1, y1, x2, y2]}
              stroke={isOpen ? "#94a3b8" : edge}
              strokeWidth={isOpen ? 1.5 : WALL}
              dash={isOpen ? [6, 6] : undefined}
              lineCap="square"
              listening={false}
            />
          );
        })}
      {showDims && (
        <>
      <Line points={[0, -18, room.width, -18]} stroke="#2563eb" strokeWidth={1} listening={false} />
      <Rect
        x={room.width / 2 - 36}
        y={-40}
        width={72}
        height={20}
        fill="#ffffff"
        stroke="#1d4ed8"
        strokeWidth={1}
        cornerRadius={3}
        onMouseEnter={(e) => {
          const stage = e.target.getStage();
          if (stage) stage.container().style.cursor = "text";
        }}
        onMouseLeave={(e) => {
          const stage = e.target.getStage();
          if (stage) stage.container().style.cursor = "";
        }}
        onPointerClick={(e) => {
          e.cancelBubble = true;
          onSelect(false);
          const pos = e.target.getStage()?.getPointerPosition();
          if (pos) onEditDimension?.("width", pos);
        }}
      />
      <Text x={room.width / 2 - 28} y={-36} text={wLabel} fontSize={13} fontStyle="bold" fill="#1d4ed8" listening={false} />
      <Line points={[-18, 0, -18, room.height]} stroke="#2563eb" strokeWidth={1} listening={false} />
      <Rect
        x={-70}
        y={room.height / 2 - 10}
        width={56}
        height={20}
        fill="#ffffff"
        stroke="#1d4ed8"
        strokeWidth={1}
        cornerRadius={3}
        onMouseEnter={(e) => {
          const stage = e.target.getStage();
          if (stage) stage.container().style.cursor = "text";
        }}
        onMouseLeave={(e) => {
          const stage = e.target.getStage();
          if (stage) stage.container().style.cursor = "";
        }}
        onPointerClick={(e) => {
          e.cancelBubble = true;
          onSelect(false);
          const pos = e.target.getStage()?.getPointerPosition();
          if (pos) onEditDimension?.("height", pos);
        }}
      />
      <Text x={-64} y={room.height / 2 - 6} text={hLabel} fontSize={13} fontStyle="bold" fill="#1d4ed8" listening={false} />
        </>
      )}
      <Text x={10} y={10} text={locked ? `🔒 ${room.name}` : room.name} fontSize={11} fill="#64748b" listening={false} />
      </Group>
      {handles && draggable && (
        <>
          <GrowHandles width={room.width} height={room.height} onStart={onResizeStart} />
          <RotateKnob width={room.width} onCommit={onRotate} />
        </>
      )}
    </Group>
  );
}
