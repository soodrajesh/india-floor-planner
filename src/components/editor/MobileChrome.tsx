"use client";

import { Copy, DoorOpen, Ellipsis, Hand, LayoutGrid, Minus, MousePointer2, Pencil, Ruler, Square, Trash2, Undo2, type LucideIcon } from "lucide-react";
import { Ribbon } from "@/components/editor/Ribbon";
import { StatusFields } from "@/components/editor/StatusBar";
import { useUiStore } from "@/components/editor/uiStore";
import { Modal } from "@/components/ui/Modal";
import { usePlannerStore } from "@/lib/store/plannerStore";
import { areaFtToDisplay, ftToDisplay, pxToFt } from "@/lib/units";
import type { Tool } from "@/lib/types";

const BAR_TOOLS: Array<{ tool: Tool; icon: LucideIcon; label: string }> = [
  { tool: "select", icon: MousePointer2, label: "Select" },
  { tool: "room", icon: Square, label: "Room" },
  { tool: "wall", icon: Minus, label: "Wall" },
  { tool: "door", icon: DoorOpen, label: "Door" },
  { tool: "measure", icon: Ruler, label: "Measure" },
];

const barButton = "flex h-14 short:h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-slate-700 active:bg-amber-50 disabled:opacity-40";

/** Thumb-reach toolbar for phones: the tools you switch between most, undo, the symbol drawer and a More sheet. */
export function MobileBar() {
  const tool = usePlannerStore((s) => s.tool);
  const setTool = usePlannerStore((s) => s.setTool);
  const canUndo = usePlannerStore((s) => s.historyPast.length > 0);
  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const { setSidebarOpen, openDialog } = useUiStore();
  return (
    <div role="toolbar" aria-label="Tools" className="flex border-t border-slate-300 bg-white pb-[env(safe-area-inset-bottom)] desk:hidden">
      {BAR_TOOLS.map(({ tool: id, icon: Icon, label }) => (
        <button key={id} type="button" aria-pressed={tool === id} onClick={() => setTool(id)} className={`${barButton} ${tool === id ? "bg-amber-100 text-amber-900" : ""}`}>
          <Icon className="h-5 w-5" aria-hidden />
          {label}
        </button>
      ))}
      <button type="button" aria-label="Undo" disabled={!canUndo} onClick={() => usePlannerStore.getState().undo()} className={barButton}>
        <Undo2 className="h-5 w-5" aria-hidden />
        Undo
      </button>
      <button type="button" aria-label="Toggle tools panel" aria-expanded={sidebarOpen} onClick={() => setSidebarOpen(!sidebarOpen)} className={`${barButton} ${sidebarOpen ? "bg-amber-100 text-amber-900" : ""}`}>
        <LayoutGrid className="h-5 w-5" aria-hidden />
        Symbols
      </button>
      <button type="button" aria-label="More actions" onClick={() => openDialog("more")} className={barButton}>
        <Ellipsis className="h-5 w-5" aria-hidden />
        More
      </button>
    </div>
  );
}

/** One line about the selection, with an Edit button. Replaces the desktop properties bar. */
export function MobileSelectionChip() {
  const selection = usePlannerStore((s) => s.selection);
  const project = usePlannerStore((s) => s.project);
  const openDialog = useUiStore((s) => s.openDialog);
  if (!selection.length) return null;
  const floor = project.floors.find((f) => f.id === project.activeFloorId) ?? project.floors[0];
  const only = selection.length === 1 ? selection[0] : null;
  const room = only?.kind === "room" ? floor.rooms.find((r) => r.id === only.id) : undefined;
  const piece = only?.kind === "furniture" ? floor.furniture.find((r) => r.id === only.id) : undefined;
  const opening = only?.kind === "opening" ? floor.openings.find((r) => r.id === only.id) : undefined;
  const box = room ?? piece;
  const title = selection.length > 1 ? `${selection.length} items selected` : (room?.name ?? piece?.name ?? opening?.label ?? (only ? only.kind[0].toUpperCase() + only.kind.slice(1) : ""));
  const detail = box
    ? `${ftToDisplay(pxToFt(box.width), project.unit)} × ${ftToDisplay(pxToFt(box.height), project.unit)}${room ? ` · ${areaFtToDisplay(pxToFt(room.width) * pxToFt(room.height), project.unit)}` : ""}`
    : opening
      ? ftToDisplay(pxToFt(opening.width), project.unit)
      : "";
  return (
    <div className="absolute bottom-3 left-3 right-36 z-20 flex items-center gap-2 rounded-lg border border-slate-300 bg-white p-1.5 pl-3 shadow-md desk:hidden">
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold text-slate-900">{title}</div>
        {detail && <div className="truncate text-xs text-slate-600">{detail}</div>}
      </div>
      <button type="button" onClick={() => openDialog("edit")} className="flex h-11 items-center gap-1 rounded-md bg-amber-400 px-3 text-sm font-semibold text-slate-900 active:bg-amber-300">
        <Pencil className="h-4 w-4" aria-hidden />
        Edit
      </button>
    </div>
  );
}

/** Size, position, angle and name as big stacked fields, plus the destructive actions. */
export function EditSheet({ onClose }: { onClose: () => void }) {
  const hasSelection = usePlannerStore((s) => s.selection.length > 0);
  const store = usePlannerStore.getState;
  return (
    <Modal title="Edit selection" onClose={onClose}>
      <StatusFields stacked />
      <div className="mt-4 grid grid-cols-3 gap-2">
        <button type="button" disabled={!hasSelection} onClick={() => store().duplicateSelection()} className="flex h-12 items-center justify-center gap-1.5 rounded border border-slate-300 text-sm font-medium disabled:opacity-40">
          <Copy className="h-4 w-4" aria-hidden /> Duplicate
        </button>
        <button
          type="button"
          disabled={!hasSelection}
          onClick={() => {
            store().deleteSelection();
            onClose();
          }}
          className="flex h-12 items-center justify-center gap-1.5 rounded border border-red-300 text-sm font-medium text-red-700 disabled:opacity-40"
        >
          <Trash2 className="h-4 w-4" aria-hidden /> Delete
        </button>
        <button type="button" onClick={onClose} className="h-12 rounded bg-amber-400 text-sm font-semibold text-slate-900">
          Done
        </button>
      </div>
    </Modal>
  );
}

/** Everything the desktop ribbon does (undo, redo, copy, rotate, align, lock, fills) as large buttons, plus the tools that did not fit the bar. */
export function MoreSheet({ onClose, onExport }: { onClose: () => void; onExport: () => void }) {
  const tool = usePlannerStore((s) => s.tool);
  const store = usePlannerStore.getState;
  const pick = (t: Tool) => {
    store().setTool(t);
    onClose();
  };
  const tile = "flex min-h-16 flex-col items-center justify-center gap-1 rounded border border-slate-200 bg-white text-xs";
  return (
    <Modal title="More" onClose={onClose}>
      <div className="grid grid-cols-4 gap-2">
        <button type="button" className={`${tile} ${tool === "pan" ? "bg-amber-100" : ""}`} onClick={() => pick("pan")}>
          <Hand className="h-4 w-4" aria-hidden /> Pan
        </button>
        <button type="button" className={`${tile} ${tool === "window" ? "bg-amber-100" : ""}`} onClick={() => pick("window")}>
          <Square className="h-4 w-4" aria-hidden /> Window
        </button>
      </div>
      <h3 className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-slate-600">Edit the selection</h3>
      {/* the sheet covers the plan, so close it after any action to show the result */}
      <div onClickCapture={(e) => (e.target as HTMLElement).closest("button:not(:disabled)") && setTimeout(onClose, 0)}>
        <Ribbon onExport={onExport} grid />
      </div>
    </Modal>
  );
}
