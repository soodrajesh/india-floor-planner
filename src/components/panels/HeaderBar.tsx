"use client";

import { useRef } from "react";
import {
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  Grid3x3,
  Magnet,
  Crosshair,
  Compass,
  Download,
  Upload,
  FileImage,
  Plus,
} from "lucide-react";
import { usePlannerStore } from "@/lib/store";
import { exportProjectJson, importProjectJson } from "@/lib/persistence";

export function HeaderBar() {
  const fileRef = useRef<HTMLInputElement>(null);
  const {
    project,
    stageScale,
    setProjectName,
    setUnit,
    undo,
    redo,
    toggleGrid,
    toggleSnap,
    toggleSnapObjects,
    toggleVastu,
    setStageView,
    newProject,
    replaceProject,
    persist,
  } = usePlannerStore();

  const exportPng = () => {
    const canvas = document.querySelector("canvas");
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `${project.name.replace(/\s+/g, "-").toLowerCase()}-floor.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const exportJson = () => {
    const blob = new Blob([exportProjectJson(project)], { type: "application/json" });
    const link = document.createElement("a");
    link.download = `${project.name.replace(/\s+/g, "-").toLowerCase()}.gharsketch.json`;
    link.href = URL.createObjectURL(blob);
    link.click();
  };

  const onImport = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const p = importProjectJson(String(reader.result));
        replaceProject(p);
      } catch {
        alert("Could not read project file.");
      }
    };
    reader.readAsText(file);
  };

  return (
    <header className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-4 py-3 shadow-sm">
      <div className="flex items-center gap-2">
        <span className="text-lg font-bold text-orange-700">GharSketch</span>
        <span className="hidden rounded-full bg-orange-100 px-2 py-0.5 text-xs font-medium text-orange-800 sm:inline">
          India
        </span>
      </div>

      <input
        className="min-w-[140px] flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium sm:max-w-xs"
        value={project.name}
        onChange={(e) => setProjectName(e.target.value)}
        aria-label="Project name"
      />

      <div className="flex items-center gap-1">
        <button type="button" onClick={undo} className="icon-btn" title="Undo">
          <Undo2 className="h-4 w-4" />
        </button>
        <button type="button" onClick={redo} className="icon-btn" title="Redo">
          <Redo2 className="h-4 w-4" />
        </button>
      </div>

      <select
        value={project.unit}
        onChange={(e) => setUnit(e.target.value as "ft" | "m")}
        className="rounded-lg border border-slate-200 px-2 py-1.5 text-sm"
      >
        <option value="ft">Feet / sq ft</option>
        <option value="m">Metres / sq m</option>
      </select>

      <button
        type="button"
        className={`icon-btn ${project.showGrid ? "bg-slate-100" : ""}`}
        onClick={toggleGrid}
        title="Grid"
      >
        <Grid3x3 className="h-4 w-4" />
      </button>
      <button
        type="button"
        className={`icon-btn ${project.snapToGrid ? "bg-slate-100" : ""}`}
        onClick={toggleSnap}
        title="Snap to grid"
      >
        <Magnet className="h-4 w-4" />
      </button>
      <button
        type="button"
        className={`icon-btn ${project.snapToObjects ? "bg-slate-100" : ""}`}
        onClick={toggleSnapObjects}
        title="Snap doors/windows to room edges"
      >
        <Crosshair className="h-4 w-4" />
      </button>
      <button
        type="button"
        className={`icon-btn ${project.showVastu ? "bg-teal-50 text-teal-800" : ""}`}
        onClick={toggleVastu}
        title="Vastu compass"
      >
        <Compass className="h-4 w-4" />
      </button>

      <button
        type="button"
        className="icon-btn"
        onClick={() => setStageView(Math.min(3, stageScale * 1.15), usePlannerStore.getState().stagePos)}
      >
        <ZoomIn className="h-4 w-4" />
      </button>
      <button
        type="button"
        className="icon-btn"
        onClick={() => setStageView(Math.max(0.25, stageScale / 1.15), usePlannerStore.getState().stagePos)}
      >
        <ZoomOut className="h-4 w-4" />
      </button>

      <button type="button" onClick={persist} className="rounded-lg border px-3 py-1.5 text-sm hover:bg-slate-50">
        Save
      </button>
      <button type="button" onClick={exportPng} className="icon-btn" title="Export PNG">
        <FileImage className="h-4 w-4" />
      </button>
      <button type="button" onClick={exportJson} className="icon-btn" title="Export JSON">
        <Download className="h-4 w-4" />
      </button>
      <button type="button" onClick={() => fileRef.current?.click()} className="icon-btn" title="Import JSON">
        <Upload className="h-4 w-4" />
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImport(f);
        }}
      />
      <button
        type="button"
        onClick={() => {
          if (confirm("Start a new project? Save or export first if needed.")) newProject();
        }}
        className="flex items-center gap-1 rounded-lg bg-orange-600 px-3 py-1.5 text-sm text-white hover:bg-orange-700"
      >
        <Plus className="h-4 w-4" />
        New
      </button>
    </header>
  );
}