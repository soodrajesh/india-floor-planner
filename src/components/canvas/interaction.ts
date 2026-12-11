import type Konva from "konva";
import type { HandleId } from "@/lib/geometry/resizeHandle";
import type { SelectableKind } from "@/lib/types";

/** What canvas items need from the canvas that owns them. Keeps item components free of canvas state. */
export interface ItemCallbacks {
  pick: (kind: SelectableKind, id: string, shift: boolean) => void;
  /** Commit a drag: move the whole selection by the offset between the item's new and old position. */
  dragGroup: (kind: SelectableKind, id: string, nextX: number, nextY: number, originX: number, originY: number) => void;
  /** A drag ends with a click event; call before and after to swallow it. */
  /** Call when an item starts dragging. If it belongs to a multi-selection, the rest follow it live. */
  markDrag: (kind: SelectableKind, id: string, node: Konva.Node) => void;
  dragMove: (node: Konva.Node) => void;
  /** Put follower nodes back before the store applies the move. */
  endGroupDrag: () => void;
  consumeDragClick: () => boolean;
  beginResize: (kind: "room" | "furniture" | "opening", id: string, handle: HandleId) => void;
  openDimension: (point: { x: number; y: number }, value: string, commit: (feet: number) => void) => void;
  openMenu: (evt: MouseEvent, selectFirst: () => void) => void;
}

export const HANDLE_NAMES = new Set(["grow-handle", "rotate-handle"]);

/** Konva node id for a plan item, used to find the nodes that follow a dragged group. */
export const nodeKey = (kind: SelectableKind, id: string) => `${kind}:${id}`;
