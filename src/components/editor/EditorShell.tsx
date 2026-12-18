"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef } from "react";
import { Box, Menu } from "lucide-react";
import { copyShareLink, exportDxf, exportJson, exportPdf, exportPng, readPlanFile } from "@/components/editor/fileActions";
import { FloorTabs } from "@/components/editor/FloorTabs";
import { HelpDialog } from "@/components/editor/HelpDialog";
import { MenuBar, MobileMenuSheet } from "@/components/editor/MenuBar";
import { EditSheet, MobileBar, MobileSelectionChip, MoreSheet } from "@/components/editor/MobileChrome";
import { PlansDialog } from "@/components/editor/PlansDialog";
import { TemplatesDialog } from "@/components/editor/TemplatesDialog";
import { ReportDialog } from "@/components/editor/ReportDialog";
import { ViewBar } from "@/components/editor/ViewBar";
import { Ribbon } from "@/components/editor/Ribbon";
import { StatusBar } from "@/components/editor/StatusBar";
import { SymbolPalette } from "@/components/editor/SymbolPalette";
import { ToolPanel } from "@/components/editor/ToolPanel";
import { useUiStore } from "@/components/editor/uiStore";
import { confirmDialog, DialogHost } from "@/components/ui/dialogs";
import { MAX_SHARE_LENGTH } from "@/lib/export/shareLink";
import { usePlannerStore } from "@/lib/store/plannerStore";

// Konva needs the browser, and it is the heaviest chunk, so the shell paints first and the canvas follows.
const FloorCanvas = dynamic(() => import("@/components/canvas/FloorCanvas").then((m) => m.FloorCanvas), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-sm text-slate-600">Loading canvas…</div>,
});

const Preview3D = dynamic(() => import("@/components/editor/Preview3D").then((m) => m.Preview3D), { ssr: false });

const NOTICE_MS = 7000;

const TOOL_HINTS: Partial<Record<string, string>> = {
  room: "Click the plan to place one room",
  wall: "Click or drag to draw walls. Esc to stop",
  door: "Click a wall or room edge to place one door",
  window: "Click a wall or room edge to place one window",
  measure: "Drag from one point to another to measure (Shift = straight). Esc to cancel",
  pan: "Drag to move the page. Esc to stop",
};

export function EditorShell() {
  const projectName = usePlannerStore((s) => s.project.name);
  const tool = usePlannerStore((s) => s.tool);
  const pendingLabel = usePlannerStore((s) => s.pendingFootprint?.label ?? (s.placementCatalogId ? "symbol" : null));
  const saveError = usePlannerStore((s) => s.saveError);
  const { dialog, notice, sidebarOpen, openDialog, setNotice, setSidebarOpen } = useUiStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const store = usePlannerStore.getState;

  // Open with the whole plan in view; a phone would otherwise show one corner at 100%.
  useEffect(() => {
    const floor = usePlannerStore.getState().activeFloor();
    if (floor.rooms.length || floor.furniture.length) usePlannerStore.getState().requestFitToPlan();
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice, setNotice]);

  // On a phone the panel is a drawer: close it once a tool or symbol has been picked so the plan is in view.
  useEffect(() => {
    if (window.matchMedia("not all and (min-width: 768px) and (min-height: 501px)").matches && (tool !== "select" || pendingLabel)) setSidebarOpen(false);
  }, [tool, pendingLabel, setSidebarOpen]);

  const startNewPlan = async () => {
    const ok = await confirmDialog("The current plan stays in this browser (File > My plans) until you delete it or clear site data.", {
      title: "Start a new plan?",
      confirmLabel: "New plan",
    });
    if (ok) store().newProject();
  };

  const run = async (task: () => Promise<boolean | void>, failure: string) => {
    try {
      if ((await task()) === false) setNotice(failure);
    } catch {
      setNotice(failure);
    }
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

  const actions = {
    onNewPlan: startNewPlan,
    onOpenFile: () => fileRef.current?.click(),
    onExportJson: () => exportJson(store().project),
    onExportPng: () => run(() => exportPng(store().project), "Could not export the image."),
    onExportPdf: () => run(() => exportPdf(store().project), "Could not export the PDF."),
    onExportDxf: () => exportDxf(store().project),
    onShareLink: () =>
      run(async () => {
        const link = await copyShareLink(store().project);
        if (link === null) {
          setNotice(`This plan is too large for a link (limit about ${Math.round(MAX_SHARE_LENGTH / 1000)} KB). Export JSON instead.`);
          return;
        }
        setNotice("Link copied. Anyone with it can open a copy of this plan; nothing is uploaded.");
      }, "Could not copy the link."),
  };

  return (
    <div className="flex h-dvh flex-col bg-[#e8eaed] text-slate-800">
      <header className="relative z-30 flex min-h-12 short:min-h-11 items-center gap-1 border-b border-slate-300 bg-white px-2 pt-[env(safe-area-inset-top)] text-xs desk:min-h-10 desk:px-3">
        <button
          type="button"
          aria-label="Open menu"
          onClick={() => openDialog("menu")}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded hover:bg-slate-100 desk:hidden"
        >
          <Menu className="h-5 w-5" aria-hidden />
        </button>
        <span className="mr-1 hidden text-sm font-bold tracking-tight text-slate-900 desk:inline">HomeSketch</span>
        <MenuBar actions={actions} />
        <input
          aria-label="Plan name"
          value={projectName}
          onChange={(e) => store().setProjectName(e.target.value)}
          maxLength={80}
          className="min-w-0 flex-1 truncate rounded border border-transparent px-2 py-1 text-sm font-semibold text-slate-900 hover:border-slate-300 focus:border-slate-400 desk:ml-auto desk:w-40 desk:flex-none desk:py-0.5 desk:text-right desk:text-xs desk:font-normal desk:text-slate-600 desk:focus:text-slate-900"
        />
        <button type="button" onClick={startNewPlan} className="hidden rounded border border-slate-300 px-3 py-1 font-semibold desk:block">
          New
        </button>
        <button type="button" onClick={() => openDialog("3d")} className="inline-flex h-11 shrink-0 items-center gap-1 rounded border border-slate-300 px-3 text-sm font-semibold text-slate-900 hover:bg-slate-50 desk:h-auto desk:py-1 desk:text-xs">
          <Box className="h-4 w-4" aria-hidden /> 3D
        </button>
        <button type="button" onClick={actions.onExportJson} className="h-11 shrink-0 rounded bg-amber-400 px-3 text-sm font-semibold text-slate-900 desk:h-auto desk:py-1 desk:text-xs">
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

      <Ribbon onExport={actions.onExportJson} />
      <ViewBar />

      <div className="relative flex min-h-0 flex-1">
        {sidebarOpen && <button type="button" aria-label="Close tools panel" className="fixed inset-0 z-30 bg-slate-900/30 desk:hidden" onClick={() => setSidebarOpen(false)} />}
        <aside
          className={`${sidebarOpen ? "fixed inset-y-0 left-0 z-40 flex pb-[calc(3.5rem+env(safe-area-inset-bottom))] pt-[calc(3rem+env(safe-area-inset-top))] shadow-xl" : "hidden"} w-[248px] shrink-0 flex-col border-r border-slate-300 bg-white desk:static desk:z-auto desk:flex desk:pb-0 desk:pt-0 desk:shadow-none`}
        >
          <ToolPanel />
          <SymbolPalette />
        </aside>

        <main className="relative min-w-0 flex-1">
          {(pendingLabel || TOOL_HINTS[tool]) && (
            <div className="pointer-events-none absolute left-1/2 top-3 z-20 max-w-[90%] -translate-x-1/2 rounded bg-amber-300 px-3 py-1 text-center text-xs font-medium text-slate-900 shadow">
              {pendingLabel ? `Click the plan to place ${pendingLabel}` : TOOL_HINTS[tool]}
            </div>
          )}
          {(notice || saveError) && (
            <div role="alert" className="absolute left-1/2 top-12 z-30 max-w-md -translate-x-1/2 rounded border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800 shadow">
              {notice ?? saveError}
            </div>
          )}
          <FloorCanvas />
          <MobileSelectionChip />
        </main>
      </div>

      <FloorTabs />
      <StatusBar />
      <MobileBar />

      {dialog === "menu" && <MobileMenuSheet actions={actions} onClose={() => openDialog(null)} />}
      {dialog === "more" && <MoreSheet onExport={actions.onExportJson} onClose={() => openDialog(null)} />}
      {dialog === "edit" && <EditSheet onClose={() => openDialog(null)} />}
      {dialog === "templates" && <TemplatesDialog onClose={() => openDialog(null)} />}
      {dialog === "plans" && <PlansDialog onClose={() => openDialog(null)} />}
      {(dialog === "schedule" || dialog === "vastu" || dialog === "wiring" || dialog === "structure") && <ReportDialog initial={dialog} onClose={() => openDialog(null)} />}
      {dialog === "3d" && <Preview3D onClose={() => openDialog(null)} />}
      {dialog === "help" && <HelpDialog onClose={() => openDialog(null)} />}
      <DialogHost />
    </div>
  );
}
