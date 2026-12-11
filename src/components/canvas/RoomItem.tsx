"use client";

import { memo } from "react";
import { usePlannerStore } from "@/lib/store/plannerStore";
import { ftToDisplay, pxToFt } from "@/lib/units";
import type { Room, Tool, UnitSystem } from "@/lib/types";
import { ArchitecturalRoom } from "./ArchitecturalRoom";
import { nodeKey, type ItemCallbacks } from "./interaction";

export const RoomItem = memo(function RoomItem({
  room,
  selected,
  solo,
  tool,
  unit,
  dims,
  cb,
}: {
  room: Room;
  selected: boolean;
  solo: boolean;
  tool: Tool;
  unit: UnitSystem;
  dims: boolean;
  cb: ItemCallbacks;
}) {
  return (
    <ArchitecturalRoom
      room={room}
      selected={selected}
      handles={selected && solo && !room.locked}
      showDims={dims}
      locked={room.locked}
      unit={unit}
      draggable={tool === "select" && !room.locked}
      onSelect={(shift) => {
        if (!cb.consumeDragClick()) cb.pick("room", room.id, shift);
      }}
      nodeId={nodeKey("room", room.id)}
      onDragStart={(node) => cb.markDrag("room", room.id, node)}
      onDragMove={cb.dragMove}
      onDragEnd={(x, y) => {
        cb.endGroupDrag();
        cb.dragGroup("room", room.id, x, y, room.x, room.y);
      }}
      onRotate={(degrees) => {
        const state = usePlannerStore.getState();
        state.pushHistory();
        state.updateRoom(room.id, { rotation: degrees });
      }}
      onResizeStart={(handle) => cb.beginResize("room", room.id, handle)}
      onEditDimension={(field, point) => {
        usePlannerStore.getState().select({ kind: "room", id: room.id });
        const sizePx = field === "width" ? room.width : room.height;
        cb.openDimension(point, ftToDisplay(pxToFt(sizePx), unit), (feet) => {
          usePlannerStore.getState().select({ kind: "room", id: room.id });
          usePlannerStore.getState().setSelectionFeet(field, feet);
        });
      }}
      onContextMenu={(evt) => cb.openMenu(evt, () => usePlannerStore.getState().select({ kind: "room", id: room.id }))}
    />
  );
});
