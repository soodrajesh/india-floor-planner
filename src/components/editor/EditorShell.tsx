"use client";

import { useEffect, useRef, useState } from "react";
import { FloorCanvas } from "@/components/canvas/FloorCanvas";
import { exportJson, exportPng, readPlanFile } from "@/components/editor/fileActions";
import { FloorTabs } from "@/components/editor/FloorTabs";
import { MenuBar } from "@/components/editor/MenuBar";
import { Ribbon } from "@/components/editor/Ribbon";
import { StatusBar } from "@/components/editor/StatusBar";
import { SymbolPalette } from "@/components/editor/SymbolPalette";
import { ToolPanel } from "@/components/editor/ToolPanel";
import { usePlannerStore } from "@/lib/store/plannerStore";

const NOTICE_MS = 6000;

export function EditorShell() {
  const projectName = usePlannerStore((s) => s.project.name);
  const pendingLabel = usePlannerStore((s) => s.pendingFootprint?.label ?? (s.placementCatalogId ? "symbol" : null));
  const saveError = usePlannerStore((s) => s.saveError);
  const fileRef = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const store = usePlannerStore.getState;

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const startNewPlan = () => {
    if (window.confirm("Start a new plan? The current one stays in this browser until you export it.")) store().newProject();
  };

  const onExportPng = async () => {
    const ok = await exportPng(store().project);
    if (!ok) setNotice("Could not export the image.");
  };

  const onPickFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      store().replaceProject(await readPlanFile(file));
      store().requestFitToPlan();
    } catch (error) {
      setNotice(error instanceof Error && error.name === "ProjectFormatError" ? `Could not open that file: ${error.message}.` : "Could not open that file.");
    }
  };

  return (
    <div className="flex h-screen flex-col bg-[#e8eaed] text-slate-800">
      <header className="relative z-30 flex h-9 items-center gap-1 border-b border-slate-300 bg-white px-3 text-xs">
        <span className="mr-2 text-sm font-bold tracking-tight text-slate-900">GharSketch</span>
        <MenuBar
          actions={{
            onNewPlan: startNewPlan,
            onOpenFile: () => fileRef.current?.click(),
            onExportJson: () => exportJson(store().project),
            onExportPng,
          }}
        />
        <input
          aria-label="Plan name"
          value={projectName}
          onChange={(e) => store().setProjectName(e.target.value)}
          maxLength={80}
          className="ml-auto w-48 rounded border border-transparent px-2 py-0.5 text-right text-slate-600 hover:border-slate-300 focus:border-slate-400 focus:text-slate-900"
        />
        <button type="button" onClick={startNewPlan} className="rounded border border-slate-300 px-3 py-1 font-semibold">
          New
        </button>
        <button type="button" onClick={() => exportJson(store().project)} className="rounded bg-amber-400 px-3 py-1 font-semibold text-slate-900">
          Export
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          aria-label="Open plan file"
          onChange={(e) => {
            void onPickFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </header>

      <Ribbon onExport={() => exportJson(store().project)} />

      <div className="flex min-h-0 flex-1">
        <aside className="flex w-[248px] shrink-0 flex-col border-r border-slate-300 bg-white">
          <ToolPanel />
          <SymbolPalette />
        </aside>

        <main className="relative min-w-0 flex-1">
          {pendingLabel && (
            <div className="pointer-events-none absolute left-1/2 top-3 z-20 -translate-x-1/2 rounded bg-amber-300 px-3 py-1 text-xs font-medium text-slate-900 shadow">
              Click the plan to place {pendingLabel}
            </div>
          )}
          {(notice || saveError) && (
            <div role="alert" className="absolute left-1/2 top-12 z-30 max-w-md -translate-x-1/2 rounded border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800 shadow">
              {notice ?? saveError}
            </div>
          )}
          <FloorCanvas />
        </main>
      </div>

      <FloorTabs />
      <StatusBar />
    </div>
  );
}
