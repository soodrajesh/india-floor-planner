"use client";

import { useRef } from "react";
import { usePlannerStore } from "@/lib/store/plannerStore";
import { parseLengthToFt } from "@/lib/units";

export interface DimensionEdit {
  x: number;
  y: number;
  value: string;
  commit: (feet: number) => void;
}

/** Floating input shown over a clicked dimension chip. Enter or blur commits, Escape cancels. */
export function DimensionEditor({ edit, onClose }: { edit: DimensionEdit; onClose: () => void }) {
  const settled = useRef(false);

  const finish = (raw: string | null) => {
    if (settled.current) return;
    settled.current = true;
    if (raw !== null) {
      const feet = parseLengthToFt(raw, usePlannerStore.getState().project.unit);
      if (feet) edit.commit(feet);
    }
    onClose();
  };

  return (
    <form
      className="absolute z-40"
      style={{ left: edit.x, top: edit.y }}
      onSubmit={(e) => {
        e.preventDefault();
        const field = e.currentTarget.elements.namedItem("dim");
        if (field instanceof HTMLInputElement) finish(field.value);
      }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <input
        name="dim"
        autoFocus
        defaultValue={edit.value}
        aria-label="Edit dimension"
        onFocus={(e) => e.currentTarget.select()}
        onBlur={(e) => finish(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") finish(null);
        }}
        className="w-16 rounded border-2 border-blue-600 bg-white px-1 py-0.5 text-center text-xs font-bold text-blue-800 shadow outline-none"
      />
    </form>
  );
}
