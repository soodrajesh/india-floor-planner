"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { PX_PER_FT } from "@/lib/constants";
import { zoomToScale } from "@/components/canvas/viewport";
import { MAX_ZOOM, MIN_ZOOM } from "@/lib/constants";
import { COMPASS_NAMES, getVastuForRoom, planCentre, roomDirection } from "@/lib/plans/vastu";
import { usePlannerStore } from "@/lib/store/plannerStore";
import { areaFtToDisplay, ftToDisplay, lengthBetween, parseLengthToFt, pxToFt } from "@/lib/units";

/** True inside the phone edit sheet, where fields stack in a grid and use bigger inputs. */
const StackedContext = createContext(false);

function DimField({
  label,
  value,
  disabled,
  onCommit,
}: {
  label: string;
  value: string;
  disabled?: boolean;
  onCommit: (raw: string) => void;
}) {
  const stacked = useContext(StackedContext);
  const [draft, setDraft] = useState(value);
  const focused = useRef(false);
  const skipBlur = useRef(false);
  // Follow outside changes (undo, canvas edits) unless the user is typing here.
  useEffect(() => {
    if (!focused.current) setDraft(value);
  }, [value]);
  return (
    <label className={stacked ? "flex flex-col gap-1 text-xs font-medium" : "flex items-center gap-1"}>
      {label}
      <input
        disabled={disabled}
        value={disabled ? "" : draft}
        onFocus={() => {
          focused.current = true;
        }}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          skipBlur.current = true;
          if (draft !== value) onCommit(draft);
          e.currentTarget.blur();
        }}
        onBlur={() => {
          focused.current = false;
          if (skipBlur.current) {
            skipBlur.current = false;
            return;
          }
          if (draft !== value) onCommit(draft);
          else setDraft(value);
        }}
        className={`${stacked ? "h-11 w-full text-base" : "w-16 text-[11px]"} rounded border border-slate-300 px-1.5 py-0.5 text-slate-900 disabled:bg-slate-100`}
      />
    </label>
  );
}

/** Selection details: name, position, size, angle, Vastu hint and zoom. */
/** Selection details: name, position, size, angle, Vastu hint and zoom. `stacked` lays them out for a phone sheet. */
export function StatusFields({ stacked = false }: { stacked?: boolean }) {
  const project = usePlannerStore((s) => s.project);
  const selection = usePlannerStore((s) => s.selection);
  const stageScale = usePlannerStore((s) => s.stageScale);
  const [error, setError] = useState("");
  const floor = project.floors.find((f) => f.id === project.activeFloorId) ?? project.floors[0];
  const store = usePlannerStore.getState;

  const picked = selection.at(-1);
  const room = picked?.kind === "room" ? floor.rooms.find((r) => r.id === picked.id) : undefined;
  const piece = picked?.kind === "furniture" ? floor.furniture.find((f) => f.id === picked.id) : undefined;
  const opening = picked?.kind === "opening" ? floor.openings.find((o) => o.id === picked.id) : undefined;
  const wall = picked?.kind === "wall" ? floor.walls.find((w) => w.id === picked.id) : undefined;
  const box = room ?? piece;
  const unit = project.unit;

  const commitSize = (field: "x" | "y" | "width" | "height" | "length", raw: string) => {
    const ft = parseLengthToFt(raw, unit);
    if (ft == null) {
      setError(unit === "m" ? "Enter metres, like 3.5" : "Enter 12 or 12' 6\"");
      return;
    }
    setError("");
    store().setSelectionFeet(field, ft);
  };

  const angleSource = wall
    ? ((Math.atan2(wall.y2 - wall.y1, wall.x2 - wall.x1) * 180) / Math.PI + 360) % 360
    : (box ?? opening)?.rotation;

  const vastu = project.showVastu && room ? getVastuForRoom(room.type) : undefined;
  const direction = vastu && room ? roomDirection(room, planCentre(floor.rooms), project.northAngle) : null;

  return (
    <StackedContext.Provider value={stacked}>
    <div className={stacked ? "grid grid-cols-2 gap-3 text-sm text-slate-700" : "flex min-h-10 flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-300 bg-white px-3 py-1 text-[11px] text-slate-600"}>
      <label className={stacked ? "col-span-2 flex flex-col gap-1 text-xs font-medium" : "flex items-center gap-1"}>
        Name
        <input
          key={`${picked?.id ?? "none"}-${room?.name ?? piece?.name ?? opening?.label ?? ""}`}
          defaultValue={room?.name ?? piece?.name ?? opening?.label ?? ""}
          disabled={!(room || piece || opening)}
          onBlur={(e) => e.target.value.trim() !== (room?.name ?? piece?.name ?? opening?.label) && store().setSelectionName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          className={`${stacked ? "h-11 w-full text-base" : "w-28 text-[11px]"} rounded border border-slate-300 px-1.5 py-0.5 text-slate-900 disabled:bg-slate-100`}
        />
      </label>
      <DimField label="Left" value={box ? ftToDisplay(pxToFt(box.x), unit) : ""} disabled={!box} onCommit={(raw) => commitSize("x", raw)} />
      <DimField label="Top" value={box ? ftToDisplay(pxToFt(box.y), unit) : ""} disabled={!box} onCommit={(raw) => commitSize("y", raw)} />
      <DimField label="Height" value={box ? ftToDisplay(pxToFt(box.height), unit) : ""} disabled={!box} onCommit={(raw) => commitSize("height", raw)} />
      <DimField
        label="Width"
        value={opening ? ftToDisplay(pxToFt(opening.width), unit) : box ? ftToDisplay(pxToFt(box.width), unit) : ""}
        disabled={!box && !opening}
        onCommit={(raw) => commitSize("width", raw)}
      />
      {room && (
        <span className={stacked ? "col-span-2 flex flex-wrap items-center gap-1" : "flex items-center gap-1"}>
          <span title="No wall on that side in 3D. A neighbour's matching wall opens too.">Open sides</span>
          {(["top", "right", "bottom", "left"] as const).map((side) => {
            const on = !!room.openSides?.includes(side);
            return (
              <button
                key={side}
                type="button"
                aria-label={`${side} side open`}
                aria-pressed={on}
                onClick={() => store().toggleRoomSide(side)}
                className={`${stacked ? "h-10 px-3 text-sm" : "px-1.5 py-0.5 text-[11px]"} rounded border ${on ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-700"}`}
              >
                {side[0].toUpperCase() + side.slice(1)}
              </button>
            );
          })}
        </span>
      )}
      {wall && (
        <>
          <DimField label="Length" value={lengthBetween(wall.x1, wall.y1, wall.x2, wall.y2, unit)} onCommit={(raw) => commitSize("length", raw)} />
          <DimField
            label="Thick (in)"
            value={String(Math.round((wall.thickness / PX_PER_FT) * 12))}
            onCommit={(raw) => {
              const inches = parseFloat(raw);
              if (!Number.isFinite(inches) || inches <= 0) {
                setError("Thickness is inches, like 6");
                return;
              }
              setError("");
              store().pushHistory();
              store().updateWall(wall.id, { thickness: Math.max(4, (inches / 12) * PX_PER_FT) });
            }}
          />
        </>
      )}
      <DimField
        label="Angle"
        value={angleSource === undefined ? "" : String(Math.round(angleSource))}
        disabled={angleSource === undefined}
        onCommit={(raw) => {
          const degrees = parseFloat(raw);
          if (!Number.isFinite(degrees)) {
            setError("Angle is a number, like 90");
            return;
          }
          setError("");
          store().setSelectionRotation(degrees);
        }}
      />
      {box && <span className={stacked ? "col-span-2" : ""}>Area {areaFtToDisplay(pxToFt(box.width) * pxToFt(box.height), unit)}</span>}
      {error ? (
        <span role="alert" className={`text-red-600 ${stacked ? "col-span-2" : ""}`}>
          {error}
        </span>
      ) : vastu ? (
        <span className={`text-teal-700 ${stacked ? "col-span-2" : ""}`}>
          Vastu: {room?.name} sits {direction ? `in the ${COMPASS_NAMES[direction]}` : "at the centre"}. Ideal: {vastu.ideal}. {vastu.notes}
        </span>
      ) : (
        <span className={`text-slate-600 ${stacked ? "col-span-2" : ""}`}>{stacked ? "Type a new size and press Done. Joined walls move with it." : "Click a blue dimension and type the new size. Joined walls move with it."}</span>
      )}
      <label className={stacked ? "hidden" : "ml-auto flex items-center gap-2"}>
        Zoom
        <input
          type="range"
          min={MIN_ZOOM * 100}
          max={MAX_ZOOM * 100}
          value={Math.round(stageScale * 100)}
          aria-label="Zoom"
          onChange={(e) => zoomToScale(Number(e.target.value) / 100)}
        />
        {Math.round(stageScale * 100)}%
      </label>
    </div>
    </StackedContext.Provider>
  );
}

/** Desktop only. On a phone the same fields open from the selection chip. */
export function StatusBar() {
  return (
    <footer className="hidden desk:block">
      <StatusFields />
    </footer>
  );
}
