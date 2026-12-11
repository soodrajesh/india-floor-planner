"use client";

import { useEffect, useMemo, useRef, useState, type MutableRefObject, type RefObject } from "react";
import type Konva from "konva";
import { computeGuides, guideTargets, type Guide } from "@/lib/geometry/guides";
import type { HandleId } from "@/lib/geometry/resizeHandle";
import { selectionBounds, type Bounds } from "@/lib/geometry/transform";
import { usePlannerStore } from "@/lib/store/plannerStore";
import { snapPx } from "@/lib/units";
import type { Selection } from "@/lib/types";
import { nodeKey, type ItemCallbacks } from "./interaction";
import { currentView } from "./viewport";

/** Screen pixels within which a dragged item's edges snap to other items. */
const GUIDE_SNAP_PX = 6;

interface GroupDrag {
  lead: Konva.Node;
  leadStart: { x: number; y: number };
  followers: Array<{ node: Konva.Node; start: { x: number; y: number } }>;
  startBounds: Bounds | null;
  targets: Bounds[];
}

export interface ResizeSession {
  kind: "room" | "furniture" | "opening";
  id: string;
  handle: HandleId;
}

/**
 * Everything canvas items share: selection picks, live group drag with alignment guides,
 * resize and dimension-edit entry points. The callbacks object is stable for the life of the canvas.
 */
export function useItemCallbacks(options: {
  stageRef: RefObject<Konva.Stage | null>;
  resizeRef: MutableRefObject<ResizeSession | null>;
  openDimension: ItemCallbacks["openDimension"];
  openMenu: ItemCallbacks["openMenu"];
}) {
  const [guides, setGuides] = useState<Guide[]>([]);
  const dragClick = useRef(false);
  const groupDrag = useRef<GroupDrag | null>(null);
  const lastGuided = useRef(false);
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  const callbacks = useMemo<ItemCallbacks>(
    () => ({
      pick: (kind, id, shift) => {
        const state = usePlannerStore.getState();
        if (shift) state.toggleSelect({ kind, id });
        else state.select({ kind, id });
      },

      dragGroup: (kind, id, nextX, nextY, originX, originY) => {
        const state = usePlannerStore.getState();
        if (!state.selection.some((item) => item.kind === kind && item.id === id)) state.select({ kind, id });
        // alignment guides already placed the item exactly; grid snapping would undo that
        const snap = state.project.snapToGrid && !lastGuided.current;
        state.moveSelection(snapPx(nextX - originX, snap), snapPx(nextY - originY, snap));
        if (kind === "opening" && usePlannerStore.getState().selection.length === 1) usePlannerStore.getState().settleOpening(id);
      },

      markDrag: (kind, id, node) => {
        dragClick.current = true;
        const state = usePlannerStore.getState();
        const floor = state.activeFloor();
        const key = nodeKey(kind, id);
        const picked = new Set(state.selection.map((s) => nodeKey(s.kind, s.id)));
        const moving: Selection[] = picked.has(key) ? state.selection : [{ kind, id }];
        const movingKeys = new Set(moving.map((s) => nodeKey(s.kind, s.id)));
        const followers =
          movingKeys.size > 1
            ? (latest.current.stageRef.current?.find((n: Konva.Node) => n !== node && movingKeys.has(n.id())) ?? []).map((n) => ({ node: n, start: n.position() }))
            : [];
        groupDrag.current = {
          lead: node,
          leadStart: node.position(),
          followers,
          startBounds: selectionBounds(floor, moving),
          targets: state.project.snapToObjects ? guideTargets(floor, moving) : [],
        };
        lastGuided.current = false;
      },

      dragMove: (node) => {
        const drag = groupDrag.current;
        if (!drag || drag.lead !== node) return;
        let dx = node.x() - drag.leadStart.x;
        let dy = node.y() - drag.leadStart.y;
        let guided = false;
        if (drag.startBounds && drag.targets.length) {
          const box = { ...drag.startBounds, x: drag.startBounds.x + dx, y: drag.startBounds.y + dy };
          const result = computeGuides(box, drag.targets, GUIDE_SNAP_PX / currentView().scale);
          if (result.dx || result.dy) {
            dx += result.dx;
            dy += result.dy;
            node.position({ x: drag.leadStart.x + dx, y: drag.leadStart.y + dy });
          }
          guided = result.guides.length > 0;
          setGuides((prev) => (prev.length === 0 && result.guides.length === 0 ? prev : result.guides));
        }
        lastGuided.current = guided;
        for (const f of drag.followers) f.node.position({ x: f.start.x + dx, y: f.start.y + dy });
      },

      endGroupDrag: () => {
        const drag = groupDrag.current;
        groupDrag.current = null;
        setGuides((prev) => (prev.length ? [] : prev));
        if (drag) for (const f of drag.followers) f.node.position(f.start);
      },

      consumeDragClick: () => {
        const was = dragClick.current;
        dragClick.current = false;
        return was;
      },

      beginResize: (kind, id, handle) => {
        usePlannerStore.getState().pushHistory();
        latest.current.resizeRef.current = { kind, id, handle };
      },

      openDimension: (point, value, commit) => latest.current.openDimension(point, value, commit),
      openMenu: (evt, selectFirst) => {
        evt.preventDefault();
        if (usePlannerStore.getState().selection.length < 2) selectFirst();
        latest.current.openMenu(evt, selectFirst);
      },
    }),
    [],
  );

  return { callbacks, guides };
}
