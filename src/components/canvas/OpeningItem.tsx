"use client";

import { Group, Text } from "react-konva";
import { usePlannerStore } from "@/lib/store/plannerStore";
import { ftToDisplay, pxToFt } from "@/lib/units";
import type { Opening, Tool, UnitSystem } from "@/lib/types";
import { GrowHandles } from "./GrowHandles";
import { OpeningGraphic } from "./OpeningGraphic";
import { RotateKnob } from "./RotateKnob";
import { HANDLE_NAMES, type ItemCallbacks } from "./interaction";
import { worldPointer } from "./viewport";

export function OpeningItem({
  opening: op,
  selected,
  solo,
  tool,
  unit,
  cb,
}: {
  opening: Opening;
  selected: boolean;
  solo: boolean;
  tool: Tool;
  unit: UnitSystem;
  cb: ItemCallbacks;
}) {
  const widthLabel = ftToDisplay(pxToFt(op.width), unit);
  return (
    <Group
      x={op.x + op.width / 2}
      y={op.y}
      offsetX={op.width / 2}
      rotation={op.rotation}
      draggable={tool === "select"}
      dragDistance={4}
      onDragStart={(e) => {
        if (HANDLE_NAMES.has(e.target.name())) e.currentTarget.stopDrag();
        else cb.markDrag();
      }}
      onMouseDown={(e) => {
        e.cancelBubble = true;
      }}
      onClick={(e) => {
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
        const node = e.currentTarget;
        cb.dragGroup("opening", op.id, node.x() - op.width / 2, node.y(), op.x, op.y);
      }}
    >
      <Group scaleX={op.flipX ? -1 : 1} scaleY={op.flipY ? -1 : 1}>
        <OpeningGraphic opening={op} selected={selected} />
        <Text
          y={16}
          text={widthLabel}
          fontSize={11}
          fontStyle="bold"
          fill="#1d4ed8"
          onClick={(e) => {
            e.cancelBubble = true;
            usePlannerStore.getState().select({ kind: "opening", id: op.id });
            const pos = e.target.getStage()?.getPointerPosition();
            if (!pos) return;
            cb.openDimension(pos, widthLabel, (feet) => {
              usePlannerStore.getState().select({ kind: "opening", id: op.id });
              usePlannerStore.getState().setSelectionFeet("width", feet);
            });
          }}
        />
      </Group>
      {selected && solo && tool === "select" && (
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
}
