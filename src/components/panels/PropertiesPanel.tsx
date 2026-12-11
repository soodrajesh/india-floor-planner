"use client";

import { useMemo } from "react";
import { usePlannerStore } from "@/lib/store";
import { ROOM_PRESETS, PX_PER_FT } from "@/lib/constants";
import { areaFtToDisplay, ftToDisplay, pxToFt } from "@/lib/units";
import { getVastuForRoom, quadrantFromRoom } from "@/lib/vastu";
import type { RoomType } from "@/lib/types";

export function PropertiesPanel() {
  const {
    project,
    selection,
    activeFloor,
    pushHistory,
    updateRoom,
    updateOpening,
    updateFurniture,
    setNorthAngle,
    deleteSelection,
    duplicateSelection,
  } = usePlannerStore();

  const floor = activeFloor();
  const picked = selection.at(-1);
  const selectedRoom = useMemo(
    () => (picked?.kind === "room" ? floor.rooms.find((r) => r.id === picked.id) : undefined),
    [floor.rooms, picked],
  );

  const totalArea = useMemo(() => {
    const sqFt = floor.rooms.reduce((sum, r) => sum + pxToFt(r.width) * pxToFt(r.height), 0);
    return areaFtToDisplay(sqFt, project.unit);
  }, [floor.rooms, project.unit]);

  const vastu = selectedRoom ? getVastuForRoom(selectedRoom.type) : undefined;
  const quadrant = selectedRoom ? quadrantFromRoom(selectedRoom, project.northAngle) : null;

  return (
    <aside className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      <div>
        <h2 className="text-sm font-semibold text-slate-800">Floor summary</h2>
        <p className="mt-1 text-xs text-slate-600">
          {floor.rooms.length} rooms · {totalArea} (sum of rectangles)
        </p>
        <p className="text-[11px] text-slate-400">
          Built-up area in RERA ads is typically higher; use as planning sketch only.
        </p>
      </div>

      <div className="space-y-2 border-t border-slate-100 pt-3">
        <label className="block text-xs font-medium text-slate-600">North direction (°)</label>
        <input
          type="range"
          min={0}
          max={359}
          value={project.northAngle}
          onChange={(e) => setNorthAngle(Number(e.target.value))}
          className="w-full"
        />
        <p className="text-xs text-slate-500">Rotate compass to match your plot facing.</p>
      </div>

      {selectedRoom && (
        <div className="space-y-2 border-t border-slate-100 pt-3">
          <h3 className="text-sm font-semibold text-slate-800">Selected room</h3>
          <input
            className="w-full rounded border border-slate-200 px-2 py-1 text-sm"
            value={selectedRoom.name}
            onChange={(e) => {
              pushHistory();
              updateRoom(selectedRoom.id, { name: e.target.value });
            }}
          />
          <select
            className="w-full rounded border border-slate-200 px-2 py-1 text-sm"
            value={selectedRoom.type}
            onChange={(e) => {
              pushHistory();
              updateRoom(selectedRoom.id, { type: e.target.value as RoomType });
            }}
          >
            {ROOM_PRESETS.map((p) => (
              <option key={p.type} value={p.type}>
                {p.label}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <label>
              Width (ft)
              <input
                type="number"
                className="mt-1 w-full rounded border px-2 py-1"
                value={pxToFt(selectedRoom.width).toFixed(1)}
                onChange={(e) => {
                  pushHistory();
                  updateRoom(selectedRoom.id, {
                    width: Math.max(1, Number(e.target.value)) * PX_PER_FT,
                  });
                }}
              />
            </label>
            <label>
              Height (ft)
              <input
                type="number"
                className="mt-1 w-full rounded border px-2 py-1"
                value={pxToFt(selectedRoom.height).toFixed(1)}
                onChange={(e) => {
                  pushHistory();
                  updateRoom(selectedRoom.id, {
                    height: Math.max(1, Number(e.target.value)) * PX_PER_FT,
                  });
                }}
              />
            </label>
          </div>
          <p className="text-xs text-slate-600">
            Size: {ftToDisplay(pxToFt(selectedRoom.width), project.unit)} ×{" "}
            {ftToDisplay(pxToFt(selectedRoom.height), project.unit)}
          </p>
          {project.showVastu && vastu && (
            <div className="rounded-lg bg-teal-50 p-2 text-xs text-teal-900">
              <p>
                <strong>Current sector:</strong> {quadrant}
              </p>
              <p>
                <strong>Ideal (Vastu):</strong> {vastu.ideal}
              </p>
              <p className="mt-1 text-teal-800">{vastu.notes}</p>
            </div>
          )}
        </div>
      )}

      {picked && (
        <div className="flex gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => duplicateSelection()}
            className="flex-1 rounded-lg border border-slate-200 py-1.5 text-xs hover:bg-slate-50"
          >
            Duplicate
          </button>
          <button
            type="button"
            onClick={() => deleteSelection()}
            className="flex-1 rounded-lg border border-red-200 py-1.5 text-xs text-red-700 hover:bg-red-50"
          >
            Delete
          </button>
        </div>
      )}

      {picked?.kind === "opening" && (
        <OpeningEditor id={picked.id} unit={project.unit} />
      )}
      {picked?.kind === "furniture" && <FurnitureEditor id={picked.id} />}
    </aside>
  );
}

function OpeningEditor({ id, unit }: { id: string; unit: "ft" | "m" }) {
  const floor = usePlannerStore((s) => s.activeFloor());
  const pushHistory = usePlannerStore((s) => s.pushHistory);
  const updateOpening = usePlannerStore((s) => s.updateOpening);
  const op = floor.openings.find((o) => o.id === id);
  if (!op) return null;
  return (
    <div className="text-xs">
      <label>
        Opening width ({unit === "ft" ? "ft" : "m"})
        <input
          type="number"
          className="mt-1 w-full rounded border px-2 py-1"
          value={pxToFt(op.width).toFixed(1)}
          onChange={(e) => {
            pushHistory();
            updateOpening(id, { width: Number(e.target.value) * PX_PER_FT });
          }}
        />
      </label>
    </div>
  );
}

function FurnitureEditor({ id }: { id: string }) {
  const floor = usePlannerStore((s) => s.activeFloor());
  const pushHistory = usePlannerStore((s) => s.pushHistory);
  const updateFurniture = usePlannerStore((s) => s.updateFurniture);
  const item = floor.furniture.find((f) => f.id === id);
  if (!item) return null;
  return (
    <div className="text-xs">
      <label>
        Rotation (°)
        <input
          type="number"
          className="mt-1 w-full rounded border px-2 py-1"
          value={item.rotation}
          onChange={(e) => {
            pushHistory();
            updateFurniture(id, { rotation: Number(e.target.value) });
          }}
        />
      </label>
    </div>
  );
}