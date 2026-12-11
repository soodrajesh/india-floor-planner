"use client";

import { useEffect } from "react";
import { PX_PER_FT } from "@/lib/constants";
import { pasteAtPointer, zoomBy } from "@/components/canvas/viewport";
import { useUiStore } from "@/components/editor/uiStore";
import type { Tool } from "@/lib/types";
import { usePlannerStore } from "@/lib/store/plannerStore";

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return el?.tagName === "INPUT" || el?.tagName === "TEXTAREA" || el?.tagName === "SELECT" || !!el?.isContentEditable;
}

const TOOL_KEYS: Record<string, Tool> = { v: "select", r: "room", w: "wall", m: "measure", h: "pan", d: "door" };

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** Global keyboard shortcuts. Everything except Escape stays out of the way while a text field has focus. */
export function useEditorShortcuts(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const store = usePlannerStore.getState();
      if (e.key === "Escape") {
        store.cancelDrafts();
        return;
      }
      if (isTyping(e.target)) return;
      const meta = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      if (e.key === "?") {
        useUiStore.getState().openDialog("help");
        return;
      }
      const arrow = ARROWS[e.key];
      if (arrow && !meta) {
        if (!store.selection.length) return;
        e.preventDefault();
        const step = PX_PER_FT / 2;
        store.nudgeSelection(arrow[0] * step, arrow[1] * step, e.shiftKey, !e.repeat);
        return;
      }
      if (meta && key === "a") {
        e.preventDefault();
        store.selectAll();
        return;
      }
      if (meta && (key === "=" || key === "+")) {
        e.preventDefault();
        zoomBy(1.25);
        return;
      }
      if (meta && key === "-") {
        e.preventDefault();
        zoomBy(1 / 1.25);
        return;
      }
      if (meta && key === "0") {
        e.preventDefault();
        store.requestFitToPlan();
        return;
      }
      if (!meta && !e.altKey && TOOL_KEYS[key]) {
        store.setTool(TOOL_KEYS[key]);
        return;
      }
      if (meta && key === "z") {
        e.preventDefault();
        if (e.shiftKey) store.redo();
        else store.undo();
        return;
      }
      if (meta && key === "y") {
        e.preventDefault();
        store.redo();
        return;
      }
      if (meta && key === "c") {
        e.preventDefault();
        store.copySelection();
        return;
      }
      if (meta && key === "v") {
        e.preventDefault();
        pasteAtPointer();
        return;
      }
      if (meta && key === "x") {
        e.preventDefault();
        store.cutSelection();
        return;
      }
      if (meta && key === "d") {
        e.preventDefault();
        store.duplicateSelection();
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        store.deleteSelection();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
