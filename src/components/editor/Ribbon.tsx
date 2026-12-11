"use client";

import {
  AlignCenter,
  ArrowDownToLine,
  ArrowUpToLine,
  ClipboardPaste,
  Copy,
  Download,
  FlipHorizontal,
  FlipVertical,
  Redo2,
  RotateCw,
  Scissors,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { PX_PER_FT } from "@/lib/constants";
import { usePlannerStore } from "@/lib/store/plannerStore";

const FILLS = ["#ffffff", "#fef3c7", "#fdba74", "#bbf7d0", "#bfdbfe", "#fbcfe8", "#e7e5e4", "#fecaca"];

function RibbonButton({ icon: Icon, label, onClick, disabled }: { icon: LucideIcon; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex w-14 flex-col items-center rounded px-1 py-1 text-[10px] hover:bg-white disabled:opacity-40 disabled:hover:bg-transparent"
    >
      <Icon className="h-4 w-4" aria-hidden />
      {label}
    </button>
  );
}

const Divider = () => <span className="mx-1 h-8 w-px bg-slate-300" aria-hidden />;

export function Ribbon({ onExport }: { onExport: () => void }) {
  const canUndo = usePlannerStore((s) => s.historyPast.length > 0);
  const canRedo = usePlannerStore((s) => s.historyFuture.length > 0);
  const hasSelection = usePlannerStore((s) => s.selection.length > 0);
  const store = usePlannerStore.getState;

  return (
    <div role="toolbar" aria-label="Edit" className="flex h-12 items-center gap-1 border-b border-slate-300 bg-[#f7f7f8] px-2">
      <RibbonButton icon={Download} label="Export" onClick={onExport} />
      <RibbonButton icon={Copy} label="Copy" onClick={() => store().copySelection()} disabled={!hasSelection} />
      <RibbonButton icon={ClipboardPaste} label="Paste" onClick={() => store().pasteClipboard()} />
      <RibbonButton icon={Scissors} label="Cut" onClick={() => store().cutSelection()} disabled={!hasSelection} />
      <RibbonButton icon={Undo2} label="Undo" onClick={() => store().undo()} disabled={!canUndo} />
      <RibbonButton icon={Redo2} label="Redo" onClick={() => store().redo()} disabled={!canRedo} />
      <Divider />
      <RibbonButton icon={AlignCenter} label="Straighten" onClick={() => store().straightenAll()} />
      <RibbonButton icon={RotateCw} label="Rotate" onClick={() => store().rotateSelection(90)} disabled={!hasSelection} />
      <RibbonButton icon={FlipHorizontal} label="Flip H" onClick={() => store().flipSelection("x")} disabled={!hasSelection} />
      <RibbonButton icon={FlipVertical} label="Flip V" onClick={() => store().flipSelection("y")} disabled={!hasSelection} />
      <RibbonButton icon={ArrowUpToLine} label="Front" onClick={() => store().orderSelection("front")} disabled={!hasSelection} />
      <RibbonButton icon={ArrowDownToLine} label="Back" onClick={() => store().orderSelection("back")} disabled={!hasSelection} />
      <Divider />
      {FILLS.map((color) => (
        <button
          key={color}
          type="button"
          aria-label={`Fill ${color}`}
          disabled={!hasSelection}
          className="h-5 w-5 rounded border border-slate-300 disabled:opacity-40"
          style={{ background: color }}
          onClick={() => store().setSelectionFill(color)}
        />
      ))}
      <span className="ml-auto text-xs text-slate-500">Scale 1′ = {PX_PER_FT}px</span>
    </div>
  );
}
