"use client";

import { memo } from "react";
import { Group, Text } from "react-konva";
import { usePlannerStore } from "@/lib/store/plannerStore";
import { ftToDisplay, pxToFt } from "@/lib/units";
import type { Opening, Tool, UnitSystem } from "@/lib/types";
import { GrowHandles } from "./GrowHandles";
import { OpeningGraphic } from "./OpeningGraphic";
import { RotateKnob } from "./RotateKnob";
import { HANDLE_NAMES, nodeKey, type ItemCallbacks } from "./interaction";
import { worldPointer } from "./viewport";

export const OpeningItem = memo(function OpeningItem({
  opening: op,
  selected,
  solo,
  tool,
  unit,
  dims,
  cb,
}: {
  opening: Opening;
  selected: boolean;
  solo: boolean;
  tool: Tool;
  unit: UnitSystem;
  dims: boolean;
  cb: ItemCallbacks;
}) {
  const widthLabel = ftToDisplay(pxToFt(op.width), unit);
  return (
    <Group
      x={op.x + op.width / 2}
      y={op.y}
      offsetX={op.width / 2}
      rotation={op.rotation}
      draggable={tool === "select" && !op.locked}
      id={nodeKey("opening", op.id)}
      onDragMove={(e) => {
        if (e.target === e.currentTarget) cb.dragMove(e.currentTarget);
      }}
      dragDistance={4}
      onDragStart={(e) => {
        if (HANDLE_NAMES.has(e.target.name())) e.currentTarget.stopDrag();
        else cb.markDrag("opening", op.id, e.currentTarget);
      }}
      onPointerDown={(e) => {
        e.cancelBubble = true;
      }}
      onPointerClick={(e) => {
        e.cancelBubble = true;
        if (cb.consumeDragClick()) return;
        const world = worldPointer(e.target.getStage());
        if (world && usePlannerStore.getState().consumeAt(world.x, world.y)) return;
        cb.pick("opening", op.id, e.evt.shiftKey);
      }}
      onContextMenu={(e) => {
        e.cancelBubble = true;
        cb.openMenu(e.evt, () => usePlannerStore.getState().select({ kind: "opening", id: op.id }));
      }}
      onDragEnd={(e) => {
        if (HANDLE_NAMES.has(e.target.name())) return;
        cb.endGroupDrag();
        const node = e.currentTarget;
        cb.dragGroup("opening", op.id, node.x() - op.width / 2, node.y(), op.x, op.y);
      }}
    >
      <Group scaleX={op.flipX ? -1 : 1} scaleY={op.flipY ? -1 : 1}>
        <OpeningGraphic opening={op} selected={selected} />
        {dims && <Text
          rotation={-op.rotation}
          y={16}
          text={widthLabel}
          fontSize={11}
          fontStyle="bold"
          fill="#1d4ed8"
          onPointerClick={(e) => {
            e.cancelBubble = true;
            usePlannerStore.getState().select({ kind: "opening", id: op.id });
            const pos = e.target.getStage()?.getPointerPosition();
            if (!pos) return;
            cb.openDimension(pos, widthLabel, (feet) => {
              usePlannerStore.getState().select({ kind: "opening", id: op.id });
              usePlannerStore.getState().setSelectionFeet("width", feet);
            });
          }}
        />}
      </Group>
      {selected && solo && tool === "select" && !op.locked && (
        <>
          <GrowHandles width={op.width} height={16} edgesOnly onStart={(handle) => cb.beginResize("opening", op.id, handle)} />
          <RotateKnob
            width={op.width}
            onCommit={(degrees) => {
              const state = usePlannerStore.getState();
              state.pushHistory();
              state.updateOpening(op.id, { rotation: degrees });
            }}
          />
        </>
      )}
    </Group>
  );
});
