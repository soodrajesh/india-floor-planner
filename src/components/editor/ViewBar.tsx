"use client";

import { Box, Columns3, Eye, FileText, Zap } from "lucide-react";
import { useUiStore } from "@/components/editor/uiStore";
import { usePlannerStore } from "@/lib/store/plannerStore";
import type { Layers } from "@/lib/types";

const LAYERS: Array<[keyof Layers, string]> = [
  ["furniture", "Furniture"],
  ["openings", "Doors and windows"],
  ["wiring", "Wiring"],
  ["measures", "Measurements"],
  ["dimensions", "Dimensions"],
  ["below", "Floor below"],
  ["structure", "Structure"],
];

/** The View menu as a toolbar: layer checkboxes and the report and 3D buttons. Desktop only; phones keep the menu. */
export function ViewBar() {
  const layers = usePlannerStore((s) => s.project.layers);
  const toggle = usePlannerStore((s) => s.toggleLayer);
  const open = useUiStore((s) => s.openDialog);
  const btn = "flex shrink-0 items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-800 hover:bg-amber-50";
  return (
    <div role="toolbar" aria-label="View" className="hidden h-10 items-center gap-3 overflow-x-auto border-b border-slate-300 bg-[#f7f7f8] px-3 text-[11px] text-slate-800 desk:flex">
      <span className="flex shrink-0 items-center gap-1 font-semibold text-slate-600">
        <Eye className="h-4 w-4" aria-hidden /> View
      </span>
      {LAYERS.map(([key, label]) => (
        <label key={key} className="flex shrink-0 items-center gap-1">
          <input type="checkbox" checked={layers[key]} onChange={() => toggle(key)} />
          {label}
        </label>
      ))}
      <span className="mx-1 h-6 w-px bg-slate-300" aria-hidden />
      <button type="button" className={btn} onClick={() => open("3d")}>
        <Box className="h-4 w-4" aria-hidden /> 3D preview
      </button>
      <button type="button" className={btn} onClick={() => open("schedule")}>
        <FileText className="h-4 w-4" aria-hidden /> Room schedule
      </button>
      <button type="button" className={btn} onClick={() => open("vastu")}>
        Vastu check
      </button>
      <button type="button" className={btn} onClick={() => open("wiring")}>
        <Zap className="h-4 w-4" aria-hidden /> Wiring check
      </button>
      <button type="button" className={btn} onClick={() => open("structure")}>
        <Columns3 className="h-4 w-4" aria-hidden /> Structure check
      </button>
    </div>
  );
}
