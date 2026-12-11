"use client";

import { useEffect, useRef, useState } from "react";
import { INDIAN_TEMPLATES } from "@/lib/plans/templates";
import { MAX_ZOOM, MIN_ZOOM, DEFAULT_STAGE_POS } from "@/lib/constants";
import { usePlannerStore } from "@/lib/store/plannerStore";
import { zoomBy } from "@/components/canvas/viewport";

interface MenuItem {
  label: string;
  action: () => void;
  disabled?: boolean;
}

interface Menu {
  label: string;
  items: MenuItem[];
}

export interface MenuBarActions {
  onNewPlan: () => void;
  onOpenFile: () => void;
  onExportJson: () => void;
  onExportPng: () => void;
}

/** Ask before replacing drawn work. Nothing to lose on an empty floor. */
function confirmReplace(what: string): boolean {
  const floor = usePlannerStore.getState().activeFloor();
  const hasWork = floor.rooms.length + floor.furniture.length + floor.walls.length + floor.openings.length > 0;
  return !hasWork || window.confirm(`${what} replaces everything on this floor. You can undo it. Continue?`);
}

export function MenuBar({ actions }: { actions: MenuBarActions }) {
  const project = usePlannerStore((s) => s.project);
  const stageScale = usePlannerStore((s) => s.stageScale);
  const [open, setOpen] = useState<string | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const store = usePlannerStore.getState;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    const onDown = (e: PointerEvent) => {
      if (!barRef.current?.contains(e.target as Node)) setOpen(null);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  const menus: Menu[] = [
    {
      label: "File",
      items: [
        { label: "New plan", action: actions.onNewPlan },
        ...INDIAN_TEMPLATES.map((t) => ({
          label: `Template: ${t.name}`,
          action: () => confirmReplace("A template") && store().applyTemplate(t.id),
        })),
        { label: "Load furnished 3 BHK", action: () => confirmReplace("The sample plan") && store().load3Bhk() },
        { label: "Open JSON…", action: actions.onOpenFile },
        { label: "Export JSON", action: actions.onExportJson },
        { label: "Export PNG", action: actions.onExportPng },
      ],
    },
    {
      label: "Home",
      items: [
        { label: "Select", action: () => store().setTool("select") },
        { label: "Add wall", action: () => store().setTool("wall") },
        { label: "Add door", action: () => store().setTool("door") },
        { label: "Add window", action: () => store().setTool("window") },
        { label: "Undo", action: () => store().undo() },
        { label: "Redo", action: () => store().redo() },
      ],
    },
    {
      label: "Design",
      items: [
        { label: project.unit === "ft" ? "Use metres" : "Use feet", action: () => store().setUnit(project.unit === "ft" ? "m" : "ft") },
        { label: project.showGrid ? "Hide grid" : "Show grid", action: () => store().toggleGrid() },
        { label: project.snapToGrid ? "Snap to grid: on" : "Snap to grid: off", action: () => store().toggleSnap() },
        { label: project.snapToObjects ? "Edge snap: on" : "Edge snap: off", action: () => store().toggleSnapObjects() },
        { label: project.showVastu ? "Hide Vastu hints" : "Show Vastu hints", action: () => store().toggleVastu() },
        { label: "Rotate north 15°", action: () => store().setNorthAngle(project.northAngle + 15) },
      ],
    },
    {
      label: "Page",
      items: [
        { label: "Zoom in", action: () => zoomBy(1.25), disabled: stageScale >= MAX_ZOOM },
        { label: "Zoom out", action: () => zoomBy(1 / 1.25), disabled: stageScale <= MIN_ZOOM },
        { label: "Fit plan", action: () => store().requestFitToPlan() },
        { label: "100%", action: () => store().setStageView(1, { ...DEFAULT_STAGE_POS }) },
      ],
    },
  ];

  return (
    <div ref={barRef} className="flex items-center gap-1">
      {menus.map((menu) => (
        <div key={menu.label} className="relative z-30">
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={open === menu.label}
            onClick={() => setOpen(open === menu.label ? null : menu.label)}
            className={`rounded px-2 py-1 ${open === menu.label ? "bg-slate-200 text-slate-900" : "text-slate-700 hover:bg-slate-100"}`}
          >
            {menu.label}
          </button>
          {open === menu.label && (
            <div role="menu" className="absolute left-0 top-full mt-1 min-w-48 rounded-md border border-slate-200 bg-white py-1 shadow-lg">
              {menu.items.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  className="block w-full px-3 py-1.5 text-left hover:bg-amber-50 disabled:text-slate-400 disabled:hover:bg-transparent"
                  onClick={() => {
                    item.action();
                    setOpen(null);
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
