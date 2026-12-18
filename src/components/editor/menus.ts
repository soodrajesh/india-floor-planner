"use client";

import { applyTemplateWithConfirm } from "@/components/editor/templateActions";
import { useUiStore } from "@/components/editor/uiStore";
import { zoomBy } from "@/components/canvas/viewport";
import { confirmDialog, promptDialog } from "@/components/ui/dialogs";
import { DEFAULT_STAGE_POS, MAX_ZOOM, MIN_ZOOM } from "@/lib/constants";
import { INDIAN_TEMPLATES } from "@/lib/plans/templates";
import { usePlannerStore } from "@/lib/store/plannerStore";

export interface MenuItem {
  label: string;
  action: () => void;
  disabled?: boolean;
}

/** A non-clickable group title inside a menu. */
export interface MenuHeading {
  heading: string;
}

export interface Menu {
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

/** The app's menus. Shared by the desktop dropdowns and the phone menu sheet. */
export function useMenus(actions: MenuBarActions): Menu[] {
  const project = usePlannerStore((s) => s.project);
  const stageScale = usePlannerStore((s) => s.stageScale);
  const store = usePlannerStore.getState;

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
        { label: project.roof.style === "pitched" ? "Roof: switch to flat" : "Roof: switch to sloped", action: () => store().setRoof({ style: project.roof.style === "pitched" ? "flat" : "pitched" }) },
        { label: `Set north angle… (now ${Math.round(project.northAngle)}°)`, action: () => setNorth() },
        { label: "Detect rooms from walls", action: () => { const r = store().detectRooms(); useUiStore.getState().setNotice(r.added || r.retyped ? `Made ${r.added} room(s) from walls, typed ${r.retyped} more.` : "No new rooms found: every closed area is already a room."); } },
        { label: "Align floors to ground floor", action: () => { const n = store().alignFloors(); useUiStore.getState().setNotice(n ? `Moved ${n} floor${n === 1 ? "" : "s"} to line up with the ground floor. Undo reverts.` : "Floors are already lined up."); } },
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
        { label: `${project.layers.wiring ? "✓" : "  "} Wiring`, action: () => store().toggleLayer("wiring") },
        { label: "3D preview…", action: () => useUiStore.getState().openDialog("3d") },
        { label: "Room schedule…", action: () => useUiStore.getState().openDialog("schedule") },
        { label: "Vastu check…", action: () => useUiStore.getState().openDialog("vastu") },
        { label: `${project.layers.below ? "✓" : "  "} Floor below (faint)`, action: () => store().toggleLayer("below") },
        { label: `${project.layers.structure ? "✓" : "  "} Structure (columns, beams)`, action: () => store().toggleLayer("structure") },
        { label: "Structure check…", action: () => useUiStore.getState().openDialog("structure") },
        { label: "Wiring check…", action: () => useUiStore.getState().openDialog("wiring") },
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
  return menus;
}
