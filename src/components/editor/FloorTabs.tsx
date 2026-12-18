"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { confirmDialog } from "@/components/ui/dialogs";
import { usePlannerStore } from "@/lib/store/plannerStore";

export function FloorTabs() {
  const floors = usePlannerStore((s) => s.project.floors);
  const activeId = usePlannerStore((s) => s.project.activeFloorId);
  const [renaming, setRenaming] = useState<string | null>(null);
  const store = usePlannerStore.getState;

  return (
    <nav aria-label="Floors" className="flex h-9 items-end gap-1 overflow-x-auto pointer-coarse:h-12 short:h-9 border-t border-slate-300 bg-[#f7f7f8] px-2">
      {floors.map((floor) => {
        const active = floor.id === activeId;
        return (
          <div
            key={floor.id}
            className={`flex items-center gap-1 rounded-t border border-b-0 px-2 py-1 text-[11px] pointer-coarse:px-3 pointer-coarse:py-2.5 pointer-coarse:text-sm ${active ? "border-slate-300 bg-white font-semibold" : "border-transparent text-slate-600 hover:bg-white/70"}`}
          >
            {renaming === floor.id ? (
              <input
                autoFocus
                defaultValue={floor.name}
                aria-label="Floor name"
                className="w-24 rounded border border-slate-300 px-1"
                onBlur={(e) => {
                  store().renameFloor(floor.id, e.target.value);
                  setRenaming(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                  if (e.key === "Escape") setRenaming(null);
                }}
              />
            ) : (
              <button
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => store().setActiveFloor(floor.id)}
                onDoubleClick={() => setRenaming(floor.id)}
                title="Double-click to rename"
              >
                {floor.name}
              </button>
            )}
            {floors.length > 1 && active && (
              <button
                type="button"
                aria-label={`Remove ${floor.name}`}
                className="flex h-6 w-6 items-center justify-center rounded text-slate-600 hover:bg-red-50 hover:text-red-600 pointer-coarse:h-9 pointer-coarse:w-9"
                onClick={async () => (await confirmDialog(`Remove ${floor.name} and everything on it? You can undo it.`, { title: "Remove floor?", confirmLabel: "Remove", danger: true })) && store().removeFloor(floor.id)}
              >
                <X className="h-3 w-3" aria-hidden />
              </button>
            )}
          </div>
        );
      })}
      <button type="button" aria-label="Add floor" onClick={() => store().addFloor()} className="mb-0.5 rounded p-1 text-slate-600 hover:bg-white pointer-coarse:p-2.5">
        <Plus className="h-3.5 w-3.5" aria-hidden />
      </button>
    </nav>
  );
}
