"use client";

import { useEffect } from "react";
import { usePlannerStore } from "@/lib/store/plannerStore";
import { clientToWorld, pasteAtPointer } from "./viewport";

const ITEMS: Array<[label: string, run: () => void]> = [
  ["Copy", () => usePlannerStore.getState().copySelection()],
  ["Duplicate", () => usePlannerStore.getState().duplicateSelection()],
  ["Bring to front", () => usePlannerStore.getState().orderSelection("front")],
  ["Send to back", () => usePlannerStore.getState().orderSelection("back")],
  ["Rotate 90°", () => usePlannerStore.getState().rotateSelection(90)],
  ["Delete", () => usePlannerStore.getState().deleteSelection()],
];

const PASTE = "Paste here";

export function ContextMenu({ x, y, onClose }: { x: number; y: number; onClose: () => void }) {
  useEffect(() => {
    const close = () => onClose();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      role="menu"
      className="fixed z-50 min-w-40 rounded-md border border-slate-200 bg-white py-1 text-xs shadow-lg"
      style={{ left: x, top: y }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {[[PASTE, () => pasteAtPointer(clientToWorld(x, y))] as [string, () => void], ...ITEMS].map(([label, run]) => (
        <button
          key={label}
          type="button"
          role="menuitem"
          className="block w-full px-3 py-1.5 text-left hover:bg-amber-50"
          onClick={() => {
            run();
            onClose();
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
