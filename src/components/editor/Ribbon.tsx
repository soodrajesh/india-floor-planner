"use client";

import { createContext, useContext } from "react";
import {
  AlignCenter,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignHorizontalDistributeCenter,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  Lock,
  BoxSelect,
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
import { pasteAtPointer } from "@/components/canvas/viewport";
import { usePlannerStore } from "@/lib/store/plannerStore";

const FILLS = ["#ffffff", "#fef3c7", "#fdba74", "#bbf7d0", "#bfdbfe", "#fbcfe8", "#e7e5e4", "#fecaca"];

function RibbonButton({ icon: Icon, label, onClick, disabled }: { icon: LucideIcon; label: string; onClick: () => void; disabled?: boolean }) {
  const grid = useContext(GridContext);
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex shrink-0 flex-col items-center rounded text-[10px] disabled:opacity-40 ${grid ? "min-h-16 justify-center border border-slate-200 bg-white text-xs active:bg-amber-50" : "w-12 px-1 py-1 hover:bg-white disabled:hover:bg-transparent"}`}
    >
      <Icon className="h-4 w-4" aria-hidden />
      {label}
    </button>
  );
}

/** True when the ribbon is shown as a big-button grid in the phone sheet. */
const GridContext = createContext(false);

const Divider = () => {
  const grid = useContext(GridContext);
  return grid ? <span className="col-span-full h-0" aria-hidden /> : <span className="mx-1 h-8 w-px bg-slate-300" aria-hidden />;
};

export function Ribbon({ onExport, grid = false }: { onExport: () => void; grid?: boolean }) {
  const canUndo = usePlannerStore((s) => s.historyPast.length > 0);
  const canRedo = usePlannerStore((s) => s.historyFuture.length > 0);
  const hasSelection = usePlannerStore((s) => s.selection.length > 0);
  const multi = usePlannerStore((s) => s.selection.length > 1);
  const three = usePlannerStore((s) => s.selection.length > 2);
  const store = usePlannerStore.getState;

  return (
    <GridContext.Provider value={grid}>
    <div role="toolbar" aria-label="Edit" className={grid ? "grid grid-cols-4 gap-2" : "hidden h-12 items-center gap-0.5 overflow-x-auto border-b border-slate-300 bg-[#f7f7f8] px-2 desk:flex"}>
      <RibbonButton icon={Download} label="Export" onClick={onExport} />
      <RibbonButton icon={Copy} label="Copy" onClick={() => store().copySelection()} disabled={!hasSelection} />
      <RibbonButton icon={ClipboardPaste} label="Paste" onClick={() => pasteAtPointer()} />
      <RibbonButton icon={Scissors} label="Cut" onClick={() => store().cutSelection()} disabled={!hasSelection} />
      <RibbonButton icon={Undo2} label="Undo" onClick={() => store().undo()} disabled={!canUndo} />
      <RibbonButton icon={Redo2} label="Redo" onClick={() => store().redo()} disabled={!canRedo} />
      <Divider />
      <RibbonButton icon={BoxSelect} label="Select all" onClick={() => store().selectAll()} />
      <RibbonButton icon={AlignCenter} label="Straighten" onClick={() => store().straightenAll()} />
      <RibbonButton icon={RotateCw} label="Rotate" onClick={() => store().rotateSelection(90)} disabled={!hasSelection} />
      <RibbonButton icon={FlipHorizontal} label="Flip H" onClick={() => store().flipSelection("x")} disabled={!hasSelection} />
      <RibbonButton icon={FlipVertical} label="Flip V" onClick={() => store().flipSelection("y")} disabled={!hasSelection} />
      <RibbonButton icon={ArrowUpToLine} label="Front" onClick={() => store().orderSelection("front")} disabled={!hasSelection} />
      <RibbonButton icon={ArrowDownToLine} label="Back" onClick={() => store().orderSelection("back")} disabled={!hasSelection} />
      <Divider />
      <RibbonButton icon={AlignStartVertical} label="Left" onClick={() => store().alignSelection("left")} disabled={!multi} />
      <RibbonButton icon={AlignCenterVertical} label="Centre" onClick={() => store().alignSelection("center")} disabled={!multi} />
      <RibbonButton icon={AlignEndVertical} label="Right" onClick={() => store().alignSelection("right")} disabled={!multi} />
      <RibbonButton icon={AlignStartHorizontal} label="Top" onClick={() => store().alignSelection("top")} disabled={!multi} />
      <RibbonButton icon={AlignCenterHorizontal} label="Middle" onClick={() => store().alignSelection("middle")} disabled={!multi} />
      <RibbonButton icon={AlignEndHorizontal} label="Bottom" onClick={() => store().alignSelection("bottom")} disabled={!multi} />
      <RibbonButton icon={AlignHorizontalDistributeCenter} label="Space H" onClick={() => store().distributeSelection("x")} disabled={!three} />
      <RibbonButton icon={AlignVerticalDistributeCenter} label="Space V" onClick={() => store().distributeSelection("y")} disabled={!three} />
      <RibbonButton icon={Lock} label="Lock" onClick={() => store().toggleLockSelection()} disabled={!hasSelection} />
      <Divider />
      {FILLS.map((color) => (
        <button
          key={color}
          type="button"
          aria-label={`Fill ${color}`}
          disabled={!hasSelection}
          className={`${grid ? "h-11 w-full" : "h-5 w-5"} rounded border border-slate-300 disabled:opacity-40`}
          style={{ background: color }}
          onClick={() => store().setSelectionFill(color)}
        />
      ))}
      {!grid && <span className="ml-auto whitespace-nowrap pl-2 text-xs text-slate-600">1′ = {PX_PER_FT}px</span>}
    </div>
    </GridContext.Provider>
  );
}
