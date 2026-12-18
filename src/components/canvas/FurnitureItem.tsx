"use client";

import { memo } from "react";
import { Group, Text } from "react-konva";
import type Konva from "konva";
import { pointKindOf } from "@/lib/electrical/points";
import { usePlannerStore } from "@/lib/store/plannerStore";
import { ftToDisplay, pxToFt } from "@/lib/units";
import type { FurniturePiece, Tool, UnitSystem } from "@/lib/types";
import { FurnitureGraphic } from "./FurnitureGraphic";
import { GrowHandles } from "./GrowHandles";
import { RotateKnob } from "./RotateKnob";
import { HANDLE_NAMES, nodeKey, type ItemCallbacks } from "./interaction";
import { worldPointer } from "./viewport";

export const FurnitureItem = memo(function FurnitureItem({
  item,
  selected,
  solo,
  tool,
  unit,
  dims,
  cb,
}: {
  item: FurniturePiece;
  selected: boolean;
  solo: boolean;
  tool: Tool;
  unit: UnitSystem;
  dims: boolean;
  cb: ItemCallbacks;
}) {
  // Wiring points are tiny and numerous; their size labels would bury the plan, so show them only when selected.
  const showDims = dims && (selected || !pointKindOf(item.catalogId));
  const widthLabel = ftToDisplay(pxToFt(item.width), unit);
  const heightLabel = ftToDisplay(pxToFt(item.height), unit);
  const editDimension = (field: "width" | "height", value: string) => (e: Konva.KonvaEventObject<PointerEvent>) => {
    e.cancelBubble = true;
    usePlannerStore.getState().select({ kind: "furniture", id: item.id });
    const pos = e.target.getStage()?.getPointerPosition();
    if (!pos) return;
    cb.openDimension(pos, value, (feet) => {
      usePlannerStore.getState().select({ kind: "furniture", id: item.id });
      usePlannerStore.getState().setSelectionFeet(field, feet);
    });
  };

  return (
    <Group
      x={item.x + item.width / 2}
      y={item.y + item.height / 2}
      offsetX={item.width / 2}
      offsetY={item.height / 2}
      rotation={item.rotation}
      draggable={tool === "select" && !item.locked}
      id={nodeKey("furniture", item.id)}
      onDragMove={(e) => {
        if (e.target === e.currentTarget) cb.dragMove(e.currentTarget);
      }}
      dragDistance={4}
      onDragStart={(e) => {
        if (HANDLE_NAMES.has(e.target.name())) e.currentTarget.stopDrag();
        else cb.markDrag("furniture", item.id, e.currentTarget);
      }}
      onPointerDown={(e) => {
        e.cancelBubble = true;
      }}
      onPointerClick={(e) => {
        e.cancelBubble = true;
        if (cb.consumeDragClick()) return;
        const world = worldPointer(e.target.getStage());
        if (world && usePlannerStore.getState().consumeAt(world.x, world.y)) return;
        cb.pick("furniture", item.id, e.evt.shiftKey);
      }}
      onContextMenu={(e) => {
        e.cancelBubble = true;
        cb.openMenu(e.evt, () => usePlannerStore.getState().select({ kind: "furniture", id: item.id }));
      }}
      onDragEnd={(e) => {
        if (HANDLE_NAMES.has(e.target.name())) return;
        cb.endGroupDrag();
        const node = e.currentTarget;
        cb.dragGroup("furniture", item.id, node.x() - item.width / 2, node.y() - item.height / 2, item.x, item.y);
      }}
    >
      <Group
        x={item.width / 2}
        y={item.height / 2}
        offsetX={item.width / 2}
        offsetY={item.height / 2}
        scaleX={item.flipX ? -1 : 1}
        scaleY={item.flipY ? -1 : 1}
      >
        <FurnitureGraphic item={item} selected={selected} />
        {item.locked && <Text text="🔒" fontSize={11} x={2} y={2} listening={false} />}
        {showDims && <Text rotation={-item.rotation} y={item.height + 2} text={widthLabel} fontSize={11} fontStyle="bold" fill="#1d4ed8" onPointerClick={editDimension("width", widthLabel)} />}
        {showDims && <Text
          rotation={-item.rotation}
          x={54}
          y={item.height + 2}
          text={`× ${heightLabel}`}
          fontSize={11}
          fontStyle="bold"
          fill="#1d4ed8"
          onPointerClick={editDimension("height", heightLabel)}
        />}
      </Group>
      {selected && solo && tool === "select" && !item.locked && (
        <>
          <GrowHandles width={item.width} height={item.height} onStart={(handle) => cb.beginResize("furniture", item.id, handle)} />
          <RotateKnob
            width={item.width}
            onCommit={(degrees) => {
              const state = usePlannerStore.getState();
              state.pushHistory();
              state.updateFurniture(item.id, { rotation: degrees });
            }}
          />
        </>
      )}
    </Group>
  );
});
