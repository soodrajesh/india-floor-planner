"use client";

import { useMemo } from "react";
import { detectSpaces } from "@/lib/plans/spaces";
import { usePlannerStore } from "@/lib/store/plannerStore";
import { useUiStore } from "@/components/editor/uiStore";

/** Offers to turn wall-only areas into rooms, because wiring, 3D floors/roofs and the schedule all work from rooms. Renders nothing when there is nothing to find. */
export function DetectRoomsHint({ className = "" }: { className?: string }) {
  const floors = usePlannerStore((s) => s.project.floors);
  const count = useMemo(() => floors.reduce((n, f) => n + detectSpaces(f).length, 0), [floors]);
  if (!count) return null;
  const run = () => {
    const { added, retyped } = usePlannerStore.getState().detectRooms();
    useUiStore.getState().setNotice(`Made ${added} room${added === 1 ? "" : "s"} from walls${retyped ? ` and set the type of ${retyped} more` : ""}. Rename or retype them any time; Undo reverts.`);
  };
  return (
    <div className={`rounded border border-amber-300 bg-amber-50 p-2 text-xs text-slate-800 ${className}`}>
      <p>
        {count} area{count === 1 ? " is" : "s are"} closed in by walls but {count === 1 ? "isn't a room" : "aren't rooms"}. Wiring and the 3D floors and roof need rooms.
      </p>
      <button type="button" onClick={run} className="mt-1 h-8 rounded bg-amber-400 px-3 font-semibold text-slate-900">
        Detect rooms from walls
      </button>
    </div>
  );
}
