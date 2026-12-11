"use client";

import { usePlannerStore } from "@/lib/store";
import { ROOM_PRESETS } from "@/lib/constants";

export function RoomLibrary() {
  const pendingRoomType = usePlannerStore((s) => s.pendingRoomType);
  const setPendingRoom = usePlannerStore((s) => s.setPendingRoom);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      <h2 className="mb-2 text-sm font-semibold text-slate-800">Indian room presets</h2>
      <p className="mb-3 text-xs text-slate-500">
        Pick a room, then click the canvas. Sizes are typical carpet-area starting points (feet).
      </p>
      <div className="grid max-h-64 grid-cols-1 gap-1 overflow-y-auto sm:grid-cols-2">
        {ROOM_PRESETS.map((preset) => (
          <button
            key={preset.type}
            type="button"
            onClick={() => setPendingRoom(preset.type)}
            className={`rounded-lg border px-2 py-2 text-left text-xs transition ${
              pendingRoomType === preset.type
                ? "border-orange-400 bg-orange-50"
                : "border-slate-200 hover:border-slate-300"
            }`}
          >
            <span
              className="mr-2 inline-block h-2 w-2 rounded-full align-middle"
              style={{ background: preset.color }}
            />
            <span className="font-medium text-slate-800">{preset.label}</span>
            <span className="mt-0.5 block text-slate-500">
              {preset.widthFt}′ × {preset.heightFt}′
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}