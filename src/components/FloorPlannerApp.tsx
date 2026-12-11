"use client";

import { useEffect } from "react";
import { SmartDrawShell } from "@/components/smartdraw/SmartDrawShell";
import { usePlannerStore } from "@/lib/store";
import { PX_PER_FT } from "@/lib/constants";

export function FloorPlannerApp() {
  const hydrate = usePlannerStore((s) => s.hydrate);
  const hydrated = usePlannerStore((s) => s.hydrated);
  const deleteSelection = usePlannerStore((s) => s.deleteSelection);
  const undo = usePlannerStore((s) => s.undo);
  const redo = usePlannerStore((s) => s.redo);
  const cancelDrafts = usePlannerStore((s) => s.cancelDrafts);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const meta = e.metaKey || e.ctrlKey;
      if (e.key === "Escape") {
        cancelDrafts();
        return;
      }
      const typing = (e.target as HTMLElement).tagName === "INPUT" || (e.target as HTMLElement).tagName === "TEXTAREA" || (e.target as HTMLElement).isContentEditable;
      if (!typing && (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === "ArrowDown")) {
        e.preventDefault();
        const step = PX_PER_FT / 2;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        if (!e.repeat) usePlannerStore.getState().pushHistory();
        usePlannerStore.getState().nudgeSelection(dx, dy, e.shiftKey);
        return;
      }
      if (meta && e.key.toLowerCase() === "c" && !typing) {
        e.preventDefault();
        usePlannerStore.getState().copySelection();
        return;
      }
      if (meta && e.key.toLowerCase() === "v" && !typing) {
        e.preventDefault();
        usePlannerStore.getState().pasteClipboard();
        return;
      }
      if (meta && e.key.toLowerCase() === "x" && !typing) {
        e.preventDefault();
        usePlannerStore.getState().cutSelection();
        return;
      }
      if (meta && e.key.toLowerCase() === "d" && !typing) {
        e.preventDefault();
        usePlannerStore.getState().duplicateSelection();
        return;
      }
      if (meta && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (e.key !== "Delete" && e.key !== "Backspace") return;
      if (typing) return;
      e.preventDefault();
      deleteSelection();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [deleteSelection, undo, redo, cancelDrafts]);

  if (!hydrated) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#e8eaed] text-slate-600">
        Loading plan…
      </div>
    );
  }

  return <SmartDrawShell />;
}