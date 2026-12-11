"use client";

import { useEffect, useRef, useState } from "react";
import { confirmDialog, promptDialog } from "@/components/ui/dialogs";
import { applyTemplateWithConfirm } from "@/components/editor/templateActions";
import { INDIAN_TEMPLATES } from "@/lib/plans/templates";
import { MAX_ZOOM, MIN_ZOOM, DEFAULT_STAGE_POS } from "@/lib/constants";
import { useUiStore } from "@/components/editor/uiStore";
import { usePlannerStore } from "@/lib/store/plannerStore";
import { zoomBy } from "@/components/canvas/viewport";

interface MenuItem {
  label: string;
  action: () => void;
  disabled?: boolean;
}

/** A non-clickable group title inside a menu. */
interface MenuHeading {
  heading: string;
}

interface Menu {
  label: string;
  items: Array<MenuItem | MenuHeading>;
}

export interface MenuBarActions {
  onNewPlan: () => void;
  onOpenFile: () => void;
  onExportJson: () => void;
  onExportPng: () => void;
  onExportPdf: () => void;
  onExportDxf: () => void;
  onShareLink: () => void;
}

/** Ask before replacing drawn work. Nothing to lose on an empty floor. */
async function confirmReplace(what: string): Promise<boolean> {
  const floor = usePlannerStore.getState().activeFloor();
  const hasWork = floor.rooms.length + floor.furniture.length + floor.walls.length + floor.openings.length > 0;
  return !hasWork || confirmDialog(`${what} replaces everything on this floor. You can undo it.`, { title: "Replace this floor?", confirmLabel: "Replace" });
}

export function MenuBar({ actions }: { actions: MenuBarActions }) {
  const project = usePlannerStore((s) => s.project);
  const stageScale = usePlannerStore((s) => s.stageScale);
  const [open, setOpen] = useState<string | null>(null);
  /** Where the open dropdown sits. Fixed positioning keeps it from being clipped by the scrolling header. */
  const [anchor, setAnchor] = useState<{ left: number; top: number } | null>(null);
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

  const setNorth = async () => {
    const raw = await promptDialog("Angle from screen-up, clockwise, to geographic north, in degrees (0 to 359).", String(Math.round(project.northAngle)), "Set north angle");
    if (raw === null) return;
    const deg = parseFloat(raw);
    if (Number.isFinite(deg)) store().setNorthAngle(deg);
  };

  const templateItems = (list: typeof INDIAN_TEMPLATES): MenuItem[] => list.map((t) => ({ label: t.name, action: () => void applyTemplateWithConfirm(t.id) }));
  const flats = INDIAN_TEMPLATES.filter((t) => t.category === "flat");
  const houses = INDIAN_TEMPLATES.filter((t) => t.category === "house");

  const menus: Menu[] = [
    {
      label: "File",
      items: [
        { label: "New plan", action: actions.onNewPlan },
        { label: "My plans…", action: () => useUiStore.getState().openDialog("plans") },
        { label: "Open JSON…", action: actions.onOpenFile },
        { label: "Export JSON", action: actions.onExportJson },
        { label: "Export PDF (A4 sheet)", action: actions.onExportPdf },
        { label: "Export PNG", action: actions.onExportPng },
        { label: "Export DXF (CAD)", action: actions.onExportDxf },
        { label: "Copy share link", action: actions.onShareLink },
      ],
    },
    {
      label: "Home",
      items: [
        { label: "Select", action: () => store().setTool("select") },
        { label: "Select all", action: () => store().selectAll() },
        { label: "Pan", action: () => store().setTool("pan") },
        { label: "Measure", action: () => store().setTool("measure") },
        { label: "Add wall", action: () => store().setTool("wall") },
        { label: "Add door", action: () => store().setTool("door") },
        { label: "Add window", action: () => store().setTool("window") },
        { label: "Undo", action: () => store().undo() },
        { label: "Redo", action: () => store().redo() },
      ],
    },
    {
      label: "Templates",
      items: [
        { label: "Browse all with previews…", action: () => useUiStore.getState().openDialog("templates") },
        { heading: "Flats" },
        ...templateItems(flats),
        { heading: "Independent houses: 2 BHK" },
        ...templateItems(houses.filter((t) => t.bhk === 2)),
        { heading: "Independent houses: 3 BHK" },
        ...templateItems(houses.filter((t) => t.bhk === 3)),
        { heading: "Independent houses: 4 BHK" },
        ...templateItems(houses.filter((t) => t.bhk === 4)),
        { heading: "Sample" },
        { label: "Furnished 3 BHK (sample)", action: async () => (await confirmReplace("The sample plan")) && store().load3Bhk() },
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
        { label: `Set north angle… (now ${Math.round(project.northAngle)}°)`, action: () => setNorth() },
        { label: "Rotate plan 90° clockwise", action: () => store().rotatePlan(90) },
        { label: "Rotate plan 90° anticlockwise", action: () => store().rotatePlan(-90) },
        { label: "Rotate plan so north is up", action: () => store().alignNorthUp(), disabled: Math.round(project.northAngle) === 0 },
      ],
    },
    {
      label: "View",
      items: [
        { label: `${project.layers.furniture ? "✓" : "  "} Furniture`, action: () => store().toggleLayer("furniture") },
        { label: `${project.layers.openings ? "✓" : "  "} Doors and windows`, action: () => store().toggleLayer("openings") },
        { label: `${project.layers.measures ? "✓" : "  "} Measurements`, action: () => store().toggleLayer("measures") },
        { label: `${project.layers.dimensions ? "✓" : "  "} Dimension labels`, action: () => store().toggleLayer("dimensions") },
        { label: "Room schedule…", action: () => useUiStore.getState().openDialog("schedule") },
        { label: "Vastu check…", action: () => useUiStore.getState().openDialog("vastu") },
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
    {
      label: "Help",
      items: [{ label: "Keyboard and mouse…", action: () => useUiStore.getState().openDialog("help") }],
    },
  ];

  return (
    <div ref={barRef} className="flex items-center gap-0.5 overflow-x-auto">
      {menus.map((menu) => (
        <div key={menu.label} className="relative z-30">
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={open === menu.label}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              setAnchor({ left: Math.max(4, Math.min(rect.left, window.innerWidth - 204)), top: rect.bottom + 4 });
              setOpen(open === menu.label ? null : menu.label);
            }}
            className={`rounded px-2 py-1 ${open === menu.label ? "bg-slate-200 text-slate-900" : "text-slate-700 hover:bg-slate-100"}`}
          >
            {menu.label}
          </button>
          {open === menu.label && anchor && (
            <div
              role="menu"
              style={{ left: anchor.left, top: anchor.top }}
              className="fixed z-50 max-h-[70vh] min-w-48 overflow-y-auto rounded-md border border-slate-200 bg-white py-1 shadow-lg"
            >
              {menu.items.map((item) =>
                "heading" in item ? (
                  <div key={item.heading} role="presentation" className="mt-1 border-t border-slate-100 px-3 pb-0.5 pt-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                    {item.heading}
                  </div>
                ) : (
                <button
                  key={item.label}
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  className="block w-full px-3 py-1.5 text-left hover:bg-amber-50 disabled:text-slate-600 disabled:hover:bg-transparent"
                  onClick={() => {
                    item.action();
                    setOpen(null);
                  }}
                >
                  {item.label}
                </button>
                ),
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
