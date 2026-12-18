"use client";

import { ArrowDownToLine, ArrowUpToLine, Copy, FlipHorizontal, Lock, RotateCw, Trash2, Unlock, type LucideIcon } from "lucide-react";
import type { Bounds } from "@/lib/geometry/transform";
import { usePlannerStore } from "@/lib/store/plannerStore";
import { isCoarsePointer } from "./handleSize";

const ACTIONS: Array<{ icon: LucideIcon; label: string; run: () => void }> = [
  { icon: RotateCw, label: "Rotate 90°", run: () => usePlannerStore.getState().rotateSelection(90) },
  { icon: FlipHorizontal, label: "Flip", run: () => usePlannerStore.getState().flipSelection("x") },
  { icon: Copy, label: "Duplicate", run: () => usePlannerStore.getState().duplicateSelection() },
  { icon: ArrowUpToLine, label: "Bring to front", run: () => usePlannerStore.getState().orderSelection("front") },
  { icon: ArrowDownToLine, label: "Send to back", run: () => usePlannerStore.getState().orderSelection("back") },
  { icon: Lock, label: "Lock", run: () => usePlannerStore.getState().toggleLockSelection() },
  { icon: Trash2, label: "Delete", run: () => usePlannerStore.getState().deleteSelection() },
];

/** Quick actions floating above the selection, like SmartDraw's contextual bar. */
export function SelectionToolbar({
  bounds,
  scale,
  origin,
  viewport,
}: {
  bounds: Bounds;
  scale: number;
  origin: { x: number; y: number };
  viewport: { w: number; h: number };
}) {
  const locked = usePlannerStore((s) => {
    const f = s.activeFloor();
    return s.selection.some((item) => [...f.rooms, ...f.walls, ...f.openings, ...f.furniture].find((x) => x.id === item.id)?.locked);
  });
  const coarse = isCoarsePointer();
  const width = ACTIONS.length * (coarse ? 44 : 30) + 8;
  const centerX = origin.x + (bounds.x + bounds.width / 2) * scale;
  const topY = origin.y + bounds.y * scale;
  const bottomY = origin.y + (bounds.y + bounds.height) * scale;
  // sit above the rotate knob, or below the item when there is no room above
  const above = topY - (coarse ? 110 : 84);
  const y = above > 28 ? above : Math.min(bottomY + 14, viewport.h - 44);
  const x = Math.max(8, Math.min(centerX - width / 2, viewport.w - width - 8));
  if (bottomY < 0 || topY > viewport.h) return null;

  return (
    <div
      role="toolbar"
      aria-label="Selection actions"
      className="absolute z-20 flex gap-0.5 rounded-md border border-slate-300 bg-white p-0.5 shadow-md"
      style={{ left: x, top: y }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {ACTIONS.map(({ icon, label, run }) => {
        const Icon = label === "Lock" && locked ? Unlock : icon;
        const title = label === "Lock" && locked ? "Unlock" : label;
        return (
        <button
          key={label}
          type="button"
          title={title}
          aria-label={title}
          onClick={run}
          className={`flex items-center justify-center rounded hover:bg-amber-50 ${coarse ? "h-11 w-11" : "h-7 w-7"} ${label === "Delete" ? "hover:text-red-600" : ""}`}
        >
          <Icon className="h-4 w-4" aria-hidden />
        </button>
        );
      })}
    </div>
  );
}
