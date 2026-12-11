"use client";

import {
  MousePointer2,
  Square,
  Minus,
  DoorOpen,
  AppWindow,
  Sofa,
  Ruler,
  Hand,
} from "lucide-react";
import { usePlannerStore } from "@/lib/store";
import { TOOL_HINTS } from "@/lib/constants";
import type { Tool } from "@/lib/types";

const TOOLS: { id: Tool; icon: typeof MousePointer2; label: string }[] = [
  { id: "select", icon: MousePointer2, label: "Select" },
  { id: "room", icon: Square, label: "Room" },
  { id: "wall", icon: Minus, label: "Wall" },
  { id: "door", icon: DoorOpen, label: "Door" },
  { id: "window", icon: AppWindow, label: "Window" },
  { id: "furniture", icon: Sofa, label: "Furniture" },
  { id: "measure", icon: Ruler, label: "Measure" },
  { id: "pan", icon: Hand, label: "Pan" },
];

export function Toolbar() {
  const tool = usePlannerStore((s) => s.tool);
  const setTool = usePlannerStore((s) => s.setTool);

  return (
    <div className="flex flex-col gap-1 rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
      {TOOLS.map(({ id, icon: Icon, label }) => (
        <button
          key={id}
          type="button"
          title={TOOL_HINTS[id]}
          onClick={() => setTool(id)}
          className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition ${
            tool === id
              ? "bg-orange-100 text-orange-800 ring-1 ring-orange-300"
              : "text-slate-700 hover:bg-slate-100"
          }`}
        >
          <Icon className="h-4 w-4 shrink-0" />
          <span className="hidden xl:inline">{label}</span>
        </button>
      ))}
    </div>
  );
}