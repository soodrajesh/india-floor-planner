"use client";

import { useMemo } from "react";
import { floorShifts } from "@/lib/plans/align";
import { usePlannerStore } from "@/lib/store/plannerStore";
import { useUiStore } from "@/components/editor/uiStore";

/** 3D stacks floors by where they sit on the canvas, so floors drawn in different places look shifted. Offers to line them up. */
export function AlignFloorsHint({ className = "" }: { className?: string }) {
  const floors = usePlannerStore((s) => s.project.floors);
  const count = useMemo(() => {
    const ref = [...floors].sort((a, b) => a.level - b.level)[0];
    return ref ? floorShifts(floors, ref.id).size : 0;
  }, [floors]);
  if (!count) return null;
  const run = () => {
    const n = usePlannerStore.getState().alignFloors();
    useUiStore.getState().setNotice(`Moved ${n} floor${n === 1 ? "" : "s"} to line up with the ground floor. Undo reverts.`);
  };
  return (
    <div className={`rounded border border-amber-300 bg-amber-50 p-2 text-xs text-slate-800 ${className}`}>
      <p>
        {count} floor{count === 1 ? " sits" : "s sit"} in a different place on the canvas from the ground floor, so 3D shows {count === 1 ? "it" : "them"} shifted sideways. Aligning moves each floor&apos;s top-left corner onto the ground floor&apos;s; nudge a smaller upper floor afterwards if needed.
      </p>
      <button type="button" onClick={run} className="mt-1 h-8 rounded bg-amber-400 px-3 font-semibold text-slate-900">
        Align floors
      </button>
    </div>
  );
}
