"use client";

import { useMemo } from "react";
import { DoorOpen, Hand, Minus, MousePointer2, Ruler, Square, type LucideIcon } from "lucide-react";
import { PX_PER_FT } from "@/lib/constants";
import { usePlannerStore } from "@/lib/store/plannerStore";
import { areaFtToDisplay, ftToDisplay, pxToFt } from "@/lib/units";
import type { Tool } from "@/lib/types";

const TOOLS: Array<{ tool: Tool; icon: LucideIcon; label: string }> = [
  { tool: "select", icon: MousePointer2, label: "Select" },
  { tool: "room", icon: Square, label: "Room" },
  { tool: "wall", icon: Minus, label: "Wall" },
  { tool: "measure", icon: Ruler, label: "Measure" },
  { tool: "pan", icon: Hand, label: "Pan" },
];

function ToolChip({ active, onClick, icon: Icon, label }: { active: boolean; onClick: () => void; icon: LucideIcon; label: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex flex-col items-center rounded py-1 text-[10px] pointer-coarse:py-3 pointer-coarse:text-xs ${active ? "bg-amber-100 text-amber-900" : "hover:bg-slate-100"}`}
    >
      <Icon className="h-4 w-4" aria-hidden />
      {label}
    </button>
  );
}

/** Floor totals shown under the tools. */
function FloorStats() {
  const project = usePlannerStore((s) => s.project);
  const floor = project.floors.find((f) => f.id === project.activeFloorId) ?? project.floors[0];
  const stats = useMemo(() => {
    const builtUp = floor.rooms.reduce((sum, room) => sum + pxToFt(room.width) * pxToFt(room.height), 0);
    const wallFt = floor.walls.reduce((sum, wall) => sum + Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1) / PX_PER_FT, 0);
    const doors = floor.openings.filter((o) => o.type === "door").length;
    return { builtUp, wallFt, doors, windows: floor.openings.length - doors, symbols: floor.furniture.length };
  }, [floor]);
  return (
    <div className="mx-3 mb-2 text-[11px] text-slate-700">
      {areaFtToDisplay(stats.builtUp, project.unit)} built-up · {ftToDisplay(stats.wallFt, project.unit)} of walls · {stats.doors} doors ·{" "}
      {stats.windows} windows · {stats.symbols} symbols
    </div>
  );
}

export function ToolPanel() {
  const tool = usePlannerStore((s) => s.tool);
  const setTool = usePlannerStore((s) => s.setTool);
  return (
    <>
      <div className="border-b border-slate-200 px-3 py-2 text-xs font-semibold">Tools</div>
      <div className="grid grid-cols-5 gap-1 px-2 py-2">
        {TOOLS.map((t) => (
          <ToolChip key={t.tool} active={tool === t.tool} onClick={() => setTool(t.tool)} icon={t.icon} label={t.label} />
        ))}
      </div>
      <button
        type="button"
        aria-pressed={tool === "door"}
        onClick={() => setTool("door")}
        className="mx-2 mb-1 flex items-center gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-slate-100 pointer-coarse:py-3 pointer-coarse:text-sm"
      >
        <DoorOpen className="h-3.5 w-3.5" aria-hidden /> Add door
      </button>
      <button
        type="button"
        aria-pressed={tool === "window"}
        onClick={() => setTool("window")}
        className="mx-2 mb-1 rounded px-2 py-1.5 text-left text-xs hover:bg-slate-100 pointer-coarse:py-3 pointer-coarse:text-sm"
      >
        Add window
      </button>
      <div className="mx-3 my-2 border-t border-slate-200 pt-2 text-[11px] text-slate-600">
        Drag on empty space to select. Shortcuts: V select, R room, W wall, M measure, H pan.
      </div>
      <FloorStats />
    </>
  );
}
