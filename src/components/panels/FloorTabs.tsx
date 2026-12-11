"use client";

import { usePlannerStore } from "@/lib/store";

export function FloorTabs() {
  const project = usePlannerStore((s) => s.project);
  const setActiveFloor = usePlannerStore((s) => s.setActiveFloor);
  const addFloor = usePlannerStore((s) => s.addFloor);
  const removeFloor = usePlannerStore((s) => s.removeFloor);
  const renameFloor = usePlannerStore((s) => s.renameFloor);

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm">
      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Floors</span>
      {project.floors.map((f) => (
        <div key={f.id} className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveFloor(f.id)}
            className={`rounded-lg px-3 py-1 text-sm ${
              f.id === project.activeFloorId
                ? "bg-orange-100 font-medium text-orange-900"
                : "text-slate-700 hover:bg-slate-100"
            }`}
          >
            {f.name}
          </button>
          {f.id === project.activeFloorId && (
            <input
              className="w-28 rounded border border-slate-200 px-2 py-0.5 text-xs"
              value={f.name}
              onChange={(e) => renameFloor(f.id, e.target.value)}
            />
          )}
          {project.floors.length > 1 && (
            <button
              type="button"
              className="text-xs text-red-600 hover:underline"
              onClick={() => {
                if (confirm(`Remove ${f.name}?`)) removeFloor(f.id);
              }}
            >
              ×
            </button>
          )}
        </div>
      ))}
      <button
        type="button"
        onClick={addFloor}
        className="rounded-lg border border-dashed border-slate-300 px-2 py-1 text-xs text-slate-600 hover:border-orange-400"
      >
        + Add floor
      </button>
    </div>
  );
}