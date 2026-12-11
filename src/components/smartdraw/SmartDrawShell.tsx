"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlignCenter,
  ArrowDownToLine,
  ArrowUpToLine,
  ClipboardPaste,
  Copy,
  Download,
  FlipHorizontal,
  FlipVertical,
  MousePointer2,
  Redo2,
  RotateCw,
  Scissors,
  Search,
  Square,
  Type,
  Undo2,
  Minus,
  DoorOpen,
} from "lucide-react";
import { FloorCanvas } from "@/components/canvas/FloorCanvas";
import { CatalogSymbolPreview } from "@/components/symbols/PlanSymbol";
import { OBJECT_CATALOG } from "@/lib/objectCatalog";
import { ROOM_FOOTPRINTS, SYMBOL_LIBRARIES } from "@/lib/symbolLibraries";
import { PX_PER_FT } from "@/lib/constants";
import { areaFtToDisplay, ftToDisplay, lengthBetween, parseLengthToFt, pxToFt } from "@/lib/units";
import { usePlannerStore } from "@/lib/store";
import { exportProjectJson, importProjectJson } from "@/lib/persistence";

const DND_FOOTPRINT = "application/x-gharsketch-footprint";

export function SmartDrawShell() {
  const project = usePlannerStore((s) => s.project);
  const tool = usePlannerStore((s) => s.tool);
  const setTool = usePlannerStore((s) => s.setTool);
  const undo = usePlannerStore((s) => s.undo);
  const redo = usePlannerStore((s) => s.redo);
  const selection = usePlannerStore((s) => s.selection);
  const floor = usePlannerStore((s) => s.activeFloor());
  const stageScale = usePlannerStore((s) => s.stageScale);
  const stagePos = usePlannerStore((s) => s.stagePos);
  const setStageView = usePlannerStore((s) => s.setStageView);
  const setPlacementCatalogId = usePlannerStore((s) => s.setPlacementCatalogId);
  const [library, setLibrary] = useState<(typeof SYMBOL_LIBRARIES)[number]["id"]>("rooms");
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  const [menu, setMenu] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const picked = selection.at(-1);
  const selectedRoom =
    picked?.kind === "room" ? floor.rooms.find((r) => r.id === picked.id) : undefined;
  const selectedFurniture =
    picked?.kind === "furniture" ? floor.furniture.find((f) => f.id === picked.id) : undefined;
  const selectedOpening =
    picked?.kind === "opening" ? floor.openings.find((o) => o.id === picked.id) : undefined;
  const selectedWall =
    picked?.kind === "wall" ? floor.walls.find((w) => w.id === picked.id) : undefined;
  const box = selectedRoom ?? selectedFurniture;
  const [ghost, setGhost] = useState<
    | { kind: "catalog"; catalogId: string; label: string; x: number; y: number }
    | { kind: "footprint"; widthFt: number; heightFt: number; shape: "rect" | "l"; label: string; x: number; y: number }
    | null
  >(null);
  const dragRef = useRef<
    | ({
        startX: number;
        startY: number;
        moved: boolean;
      } & NonNullable<typeof ghost>)
    | null
  >(null);
  const suppressClick = useRef(false);
  const [dimError, setDimError] = useState("");
  const commitDim = (field: "x" | "y" | "width" | "height" | "length", raw: string) => {
    const ft = parseLengthToFt(raw, project.unit);
    if (ft == null) {
      setDimError("Enter 12 or 12' 6\"");
      return;
    }
    setDimError("");
    usePlannerStore.getState().setSelectionFeet(field, ft);
  };
  const area =
    box != null ? areaFtToDisplay(pxToFt(box.width) * pxToFt(box.height), project.unit) : "";

  const pendingFootprint = usePlannerStore((s) => s.pendingFootprint);
  const placementCatalogId = usePlannerStore((s) => s.placementCatalogId);
  const widthRef = useRef<HTMLInputElement>(null);
  const heightRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onEdit = (e: Event) => {
      const field = (e as CustomEvent<"width" | "height">).detail;
      const el = field === "width" ? widthRef.current : heightRef.current;
      el?.focus();
      el?.select();
    };
    window.addEventListener("gharsketch-edit-dimension", onEdit);
    return () => window.removeEventListener("gharsketch-edit-dimension", onEdit);
  }, []);

  const catalogItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return OBJECT_CATALOG.filter((item) => {
      const group = item.symbolGroup ?? item.category.toLowerCase();
      if (library === "rooms") return false;
      if (group !== library) return false;
      if (!q) return true;
      return item.name.toLowerCase().includes(q);
    });
  }, [library, query]);

  const footprints = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ROOM_FOOTPRINTS.filter((f) => !q || f.label.toLowerCase().includes(q));
  }, [query]);

  const remember = (id: string) => setRecent((prev) => [id, ...prev.filter((x) => x !== id)].slice(0, 8));

  const clientToWorld = (clientX: number, clientY: number) => {
    const el = document.getElementById("canvas-host");
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (clientX < rect.left || clientY < rect.top || clientX > rect.right || clientY > rect.bottom) return null;
    const view = usePlannerStore.getState();
    return {
      x: (clientX - rect.left - view.stagePos.x) / view.stageScale,
      y: (clientY - rect.top - view.stagePos.y) / view.stageScale,
    };
  };

  const beginSymbolDrag = (e: React.PointerEvent, next: NonNullable<typeof ghost>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    dragRef.current = { ...next, startX: e.clientX, startY: e.clientY, moved: false };
    setGhost(next);
    const pointerId = e.pointerId;
    const move = (ev: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || ev.pointerId !== pointerId) return;
      if (Math.hypot(ev.clientX - drag.startX, ev.clientY - drag.startY) > 4) drag.moved = true;
      setGhost((current) => (current ? { ...current, x: ev.clientX, y: ev.clientY } : current));
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      endSymbolDrag(ev);
    };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
  };

  const endSymbolDrag = (e: { clientX: number; clientY: number }) => {
    const drag = dragRef.current;
    dragRef.current = null;
    setGhost(null);
    if (!drag?.moved) return;
    suppressClick.current = true;
    const world = clientToWorld(e.clientX, e.clientY);
    if (!world) return;
    if (drag.kind === "footprint") {
      usePlannerStore.getState().placeFootprint(drag.widthFt, drag.heightFt, world.x, world.y, drag.shape);
      remember(drag.label);
      return;
    }
    usePlannerStore.getState().placeCatalogAt(world.x, world.y, drag.catalogId);
    remember(drag.catalogId);
  };

  const exportPng = () => {
    const canvas = document.querySelector("canvas");
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `${project.name.replace(/\s+/g, "-").toLowerCase()}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const startBlank = () => {
    usePlannerStore.getState().newProject();
    setMenu(null);
  };

  const exportJson = () => {
    const blob = new Blob([exportProjectJson(project)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${project.name.replace(/\s+/g, "-")}.json`;
    link.click();
  };

  return (
    <div className="flex h-screen flex-col bg-[#e8eaed] text-slate-800">
      <header className="relative z-30 flex h-9 items-center gap-1 border-b border-slate-300 bg-white px-3 text-xs">
        <span className="mr-2 text-sm font-bold tracking-tight text-slate-900">GharSketch</span>
        <MenuButton
          label="File"
          open={menu === "File"}
          onOpen={() => setMenu(menu === "File" ? null : "File")}
          items={[
            { label: "New plan", action: startBlank },
            { label: "Load furnished 3 BHK", action: () => usePlannerStore.getState().load3Bhk() },
            { label: "Open JSON…", action: () => fileRef.current?.click() },
            { label: "Export JSON", action: exportJson },
            { label: "Export PNG", action: exportPng },
          ]}
        />
        <MenuButton
          label="Home"
          open={menu === "Home"}
          onOpen={() => setMenu(menu === "Home" ? null : "Home")}
          items={[
            { label: "Select", action: () => setTool("select") },
            { label: "Add wall", action: () => setTool("wall") },
            { label: "Add door", action: () => setTool("door") },
            { label: "Undo", action: undo },
            { label: "Redo", action: redo },
          ]}
        />
        <MenuButton
          label="Design"
          open={menu === "Design"}
          onOpen={() => setMenu(menu === "Design" ? null : "Design")}
          items={[
            { label: "Feet", action: () => usePlannerStore.getState().setUnit("ft") },
            { label: "Metres", action: () => usePlannerStore.getState().setUnit("m") },
            { label: project.showGrid ? "Hide grid" : "Show grid", action: () => usePlannerStore.getState().toggleGrid() },
            { label: project.snapToGrid ? "Snap off" : "Snap on", action: () => usePlannerStore.getState().toggleSnap() },
          ]}
        />
        <MenuButton
          label="Page"
          open={menu === "Page"}
          onOpen={() => setMenu(menu === "Page" ? null : "Page")}
          items={[
            { label: "Zoom in", action: () => setStageView(Math.min(2, stageScale * 1.25), stagePos) },
            { label: "Zoom out", action: () => setStageView(Math.max(0.25, stageScale / 1.25), stagePos) },
            { label: "Fit plan", action: () => usePlannerStore.getState().requestFitToPlan() },
            { label: "100%", action: () => setStageView(1, { x: 36, y: 28 }) },
          ]}
        />
        <MenuButton
          label="Options"
          open={menu === "Options"}
          onOpen={() => setMenu(menu === "Options" ? null : "Options")}
          items={[
            { label: project.snapToObjects ? "Edge snap off" : "Edge snap on", action: () => usePlannerStore.getState().toggleSnapObjects() },
            { label: "Clear selection", action: () => usePlannerStore.getState().select(null) },
          ]}
        />
        {menu && <button type="button" aria-label="Close menu" className="fixed inset-0 z-20 cursor-default" onClick={() => setMenu(null)} />}
        <span className="relative z-30 ml-auto text-slate-500">{project.name}</span>
        <button
          type="button"
          onClick={() => {
            if (confirm("Start a new plan? The current one stays in this browser until you export it.")) {
              usePlannerStore.getState().newProject();
            }
          }}
          className="rounded border border-slate-300 px-3 py-1 font-semibold"
        >
          New
        </button>
        <button type="button" onClick={exportJson} className="relative z-30 rounded bg-amber-400 px-3 py-1 font-semibold text-slate-900">
          Export
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
              try {
                usePlannerStore.getState().replaceProject(importProjectJson(String(reader.result)));
                usePlannerStore.getState().requestFitToPlan();
              } catch {
                alert("Could not open that file.");
              }
            };
            reader.readAsText(file);
            e.target.value = "";
            setMenu(null);
          }}
        />
      </header>

      <div className="flex h-12 items-center gap-1 border-b border-slate-300 bg-[#f7f7f8] px-2">
        <RibbonButton icon={Download} label="Export" onClick={exportJson} />
        <RibbonButton icon={Copy} label="Copy" onClick={() => usePlannerStore.getState().copySelection()} />
        <RibbonButton icon={ClipboardPaste} label="Paste" onClick={() => usePlannerStore.getState().pasteClipboard()} />
        <RibbonButton icon={Scissors} label="Cut" onClick={() => usePlannerStore.getState().cutSelection()} />
        <RibbonButton icon={Undo2} label="Undo" onClick={undo} />
        <RibbonButton icon={Redo2} label="Redo" onClick={redo} />
        <span className="mx-1 h-8 w-px bg-slate-300" />
        <RibbonButton icon={AlignCenter} label="Straighten" onClick={() => usePlannerStore.getState().straightenAll()} />
        <RibbonButton icon={RotateCw} label="Rotate" onClick={() => usePlannerStore.getState().rotateSelection(90)} />
        <RibbonButton icon={FlipHorizontal} label="Flip H" onClick={() => usePlannerStore.getState().flipSelection("x")} />
        <RibbonButton icon={FlipVertical} label="Flip V" onClick={() => usePlannerStore.getState().flipSelection("y")} />
        <RibbonButton icon={ArrowUpToLine} label="Front" onClick={() => usePlannerStore.getState().orderSelection("front")} />
        <RibbonButton icon={ArrowDownToLine} label="Back" onClick={() => usePlannerStore.getState().orderSelection("back")} />
        <span className="mx-1 h-8 w-px bg-slate-300" />
        {["#ffffff", "#fef3c7", "#fdba74", "#bbf7d0", "#bfdbfe", "#fbcfe8", "#e7e5e4", "#fecaca"].map((color) => (
          <button
            key={color}
            type="button"
            aria-label={`Fill ${color}`}
            className="h-5 w-5 rounded border border-slate-300"
            style={{ background: color }}
            onClick={() => usePlannerStore.getState().setSelectionFill(color)}
          />
        ))}
        <span className="ml-auto text-xs text-slate-500">Scale 1′ = {PX_PER_FT}px</span>
      </div>

      <div className="flex min-h-0 flex-1">
        <aside className="flex w-[248px] shrink-0 flex-col border-r border-slate-300 bg-white">
          <div className="border-b border-slate-200 px-3 py-2 text-xs font-semibold">Tools</div>
          <div className="grid grid-cols-4 gap-1 px-2 py-2">
            <ToolChip active={tool === "select"} onClick={() => setTool("select")} icon={MousePointer2} label="Select" />
            <ToolChip active={tool === "room"} onClick={() => setTool("room")} icon={Square} label="Shape" />
            <ToolChip active={tool === "wall"} onClick={() => setTool("wall")} icon={Minus} label="Line" />
            <ToolChip active={tool === "measure"} onClick={() => setTool("measure")} icon={Type} label="Text" />
          </div>
          <button type="button" onClick={() => setTool("wall")} className="mx-2 mb-1 rounded px-2 py-1.5 text-left text-xs hover:bg-slate-100">
            Add Wall
          </button>
          <button type="button" onClick={() => setTool("door")} className="mx-2 mb-1 flex items-center gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-slate-100">
            <DoorOpen className="h-3.5 w-3.5" /> Add Wall Opening
          </button>
          <div className="mx-3 my-2 border-t border-slate-200 pt-2 text-[11px] text-slate-500">
            Two-finger swipe slides the page. Pinch to zoom. A quick drag selects a group.
          </div>
          <div className="mx-3 mb-2 text-[11px] text-slate-700">
            {areaFtToDisplay(
              (project.floors.find((f) => f.id === project.activeFloorId)?.rooms ?? []).reduce(
                (sum, room) => sum + pxToFt(room.width) * pxToFt(room.height),
                0,
              ),
              project.unit,
            )}{" "}
            built-up ·{" "}
            {ftToDisplay(
              (project.floors.find((f) => f.id === project.activeFloorId)?.walls ?? []).reduce(
                (sum, wall) => sum + Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1) / PX_PER_FT,
                0,
              ),
              project.unit,
            )}{" "}
            of walls · {(project.floors.find((f) => f.id === project.activeFloorId)?.openings ?? []).filter((o) => o.type === "door").length} doors ·{" "}
            {(project.floors.find((f) => f.id === project.activeFloorId)?.openings ?? []).filter((o) => o.type === "window").length} windows ·{" "}
            {project.floors.find((f) => f.id === project.activeFloorId)?.furniture.length ?? 0} symbols
          </div>
          {recent.length > 0 && (
            <div className="px-3 pb-2 text-[11px] text-slate-500">Recently used: {recent.length}</div>
          )}

          <div className="border-t border-slate-200 px-3 py-2 text-xs font-semibold">Symbols</div>
          <div className="px-2">
            <div className="relative">
              <Search className="absolute left-2 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search for symbols…"
                className="w-full rounded border border-slate-300 py-1.5 pl-7 pr-2 text-xs"
              />
            </div>
            <select
              value={library}
              onChange={(e) => setLibrary(e.target.value as typeof library)}
              className="mt-2 w-full rounded border border-slate-300 px-2 py-1 text-xs"
            >
              {SYMBOL_LIBRARIES.map((lib) => (
                <option key={lib.id} value={lib.id}>
                  {lib.name}
                </option>
              ))}
            </select>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {library === "rooms" ? (
              <div className="grid grid-cols-3 gap-1.5">
                {footprints.map((fp) => (
                  <button
                    key={fp.id}
                    type="button"
                    draggable={false}
                    title={fp.label}
                    onDragStart={(ev) => ev.preventDefault()}
                    onPointerDown={(e) =>
                      beginSymbolDrag(e, {
                        kind: "footprint",
                        widthFt: fp.widthFt,
                        heightFt: fp.heightFt,
                        shape: fp.shape,
                        label: fp.label,
                        x: e.clientX,
                        y: e.clientY,
                      })
                    }
                    onClick={() => {
                      if (suppressClick.current) {
                        suppressClick.current = false;
                        return;
                      }
                      remember(fp.id);
                      usePlannerStore.getState().armFootprint(fp.widthFt, fp.heightFt, fp.shape, fp.label);
                    }}
                    className="flex h-16 flex-col items-center justify-center rounded border border-slate-200 bg-white hover:border-amber-400 hover:bg-amber-50"
                  >
                    <FootprintGlyph shape={fp.shape} />
                    <span className="mt-1 text-[10px] text-slate-600">{fp.label}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-1.5">
                {catalogItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    draggable={false}
                    onDragStart={(ev) => ev.preventDefault()}
                    onPointerDown={(e) =>
                      beginSymbolDrag(e, {
                        kind: "catalog",
                        catalogId: item.id,
                        label: item.name,
                        x: e.clientX,
                        y: e.clientY,
                      })
                    }
                    onClick={() => {
                      if (suppressClick.current) {
                        suppressClick.current = false;
                        return;
                      }
                      setPlacementCatalogId(item.id);
                      setTool("select");
                      remember(item.id);
                    }}
                    className="flex h-20 flex-col items-center justify-center rounded border border-slate-200 bg-white px-1 hover:border-amber-400"
                  >
                    <CatalogSymbolPreview catalogId={item.id} className="h-10 w-full" />
                    <span className="mt-1 line-clamp-2 text-center text-[10px] leading-tight">{item.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>

        <main className="relative min-w-0 flex-1">
          {(pendingFootprint || placementCatalogId) && (
            <div className="pointer-events-none absolute left-1/2 top-3 z-20 -translate-x-1/2 rounded bg-amber-300 px-3 py-1 text-xs font-medium text-slate-900 shadow">
              Click the plan to place {pendingFootprint?.label ?? "symbol"}
            </div>
          )}
          <FloorCanvas footprintMime={DND_FOOTPRINT} architectural />
        </main>
      </div>

      <footer className="flex h-10 items-center gap-3 border-t border-slate-300 bg-white px-3 text-[11px] text-slate-600">
        <span className="rounded border border-slate-300 px-2 py-0.5">Layer 1</span>
        <label className="flex items-center gap-1">
          Name
          <input
            key={picked?.id ?? "none"}
            defaultValue={selectedRoom?.name ?? selectedFurniture?.name ?? selectedOpening?.label ?? ""}
            disabled={!selection}
            onBlur={(e) => usePlannerStore.getState().setSelectionName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            }}
            className="w-28 rounded border border-slate-300 px-1.5 py-0.5 text-[11px] text-slate-900 disabled:bg-slate-100"
          />
        </label>
        <DimField
          label="Left"
          value={box ? ftToDisplay(pxToFt(box.x), project.unit) : ""}
          disabled={!box}
          onCommit={(raw) => commitDim("x", raw)}
        />
        <DimField
          label="Top"
          value={box ? ftToDisplay(pxToFt(box.y), project.unit) : ""}
          disabled={!box}
          onCommit={(raw) => commitDim("y", raw)}
        />
        <DimField
          inputRef={heightRef}
          label="Height"
          value={box ? ftToDisplay(pxToFt(box.height), project.unit) : ""}
          disabled={!box}
          onCommit={(raw) => commitDim("height", raw)}
        />
        <DimField
          inputRef={widthRef}
          label="Width"
          value={
            selectedOpening
              ? ftToDisplay(pxToFt(selectedOpening.width), project.unit)
              : box
                ? ftToDisplay(pxToFt(box.width), project.unit)
                : ""
          }
          disabled={!box && !selectedOpening}
          onCommit={(raw) => commitDim("width", raw)}
        />
        {selectedWall && (
          <DimField
            label="Length"
            value={lengthBetween(selectedWall.x1, selectedWall.y1, selectedWall.x2, selectedWall.y2, project.unit)}
            onCommit={(raw) => commitDim("length", raw)}
          />
        )}
        {selectedWall && (
          <DimField
            label="Thick"
            value={String(Math.round((selectedWall.thickness / PX_PER_FT) * 12))}
            onCommit={(raw) => {
              const inches = parseFloat(raw);
              if (!Number.isFinite(inches) || inches <= 0) {
                setDimError("Thickness is inches, like 6");
                return;
              }
              setDimError("");
              usePlannerStore.getState().pushHistory();
              usePlannerStore.getState().updateWall(selectedWall.id, {
                thickness: Math.max(4, (inches / 12) * PX_PER_FT),
              });
            }}
          />
        )}
        <DimField
          label="Angle"
          value={
            selectedWall
              ? String(Math.round(((Math.atan2(selectedWall.y2 - selectedWall.y1, selectedWall.x2 - selectedWall.x1) * 180) / Math.PI + 360) % 360))
              : selectedRoom || selectedFurniture || selectedOpening
                ? String(Math.round((selectedRoom ?? selectedFurniture ?? selectedOpening)!.rotation))
                : ""
          }
          disabled={!selectedRoom && !selectedFurniture && !selectedOpening && !selectedWall}
          onCommit={(raw) => {
            const degrees = parseFloat(raw);
            if (!Number.isFinite(degrees)) {
              setDimError("Angle is a number, like 90");
              return;
            }
            setDimError("");
            usePlannerStore.getState().setSelectionRotation(degrees);
          }}
        />
        {area && <span>Area {area}</span>}
        <span className={dimError ? "text-red-600" : "text-slate-400"}>
          {dimError || "Click a blue dimension and type the new size. Joined walls move with it."}
        </span>
        <label className="ml-auto flex items-center gap-2">
          <input
            type="range"
            min={20}
            max={300}
            value={Math.round(stageScale * 100)}
            onChange={(e) => {
              const next = Number(e.target.value) / 100;
              const el = document.getElementById("canvas-host");
              const cx = (el?.clientWidth ?? 800) / 2;
              const cy = (el?.clientHeight ?? 600) / 2;
              const worldX = (cx - stagePos.x) / stageScale;
              const worldY = (cy - stagePos.y) / stageScale;
              setStageView(next, { x: cx - worldX * next, y: cy - worldY * next });
            }}
          />
          {Math.round(stageScale * 100)}%
        </label>
      </footer>
      {ghost && (
        <div
          className="pointer-events-none fixed z-50 rounded bg-amber-300 px-2 py-1 text-xs font-medium text-slate-900 shadow"
          style={{ left: ghost.x + 12, top: ghost.y + 12 }}
        >
          {ghost.label}
        </div>
      )}
    </div>
  );
}

function MenuButton({
  label,
  open,
  onOpen,
  items,
}: {
  label: string;
  open: boolean;
  onOpen: () => void;
  items: { label: string; action: () => void }[];
}) {
  return (
    <div className="relative z-30">
      <button
        type="button"
        onClick={onOpen}
        className={`rounded px-2 py-1 ${open ? "bg-slate-200 text-slate-900" : "text-slate-700 hover:bg-slate-100"}`}
      >
        {label}
      </button>
      {open && (
        <div className="absolute left-0 top-full mt-1 min-w-40 rounded-md border border-slate-200 bg-white py-1 shadow-lg">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              className="block w-full px-3 py-1.5 text-left hover:bg-amber-50"
              onClick={() => {
                item.action();
                onOpen();
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function DimField({
  label,
  value,
  disabled,
  onCommit,
  inputRef,
}: {
  label: string;
  value: string;
  disabled?: boolean;
  onCommit: (raw: string) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}) {
  const [draft, setDraft] = useState(value);
  const focused = useRef(false);
  const skipBlur = useRef(false);
  useEffect(() => {
    if (!focused.current) setDraft(value);
  }, [value]);
  return (
    <label className="flex items-center gap-1">
      {label}
      <input
        ref={inputRef}
        disabled={disabled}
        value={draft}
        onFocus={() => {
          focused.current = true;
        }}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          skipBlur.current = true;
          if (draft !== value) onCommit(draft);
          (e.target as HTMLInputElement).blur();
        }}
        onBlur={() => {
          focused.current = false;
          if (skipBlur.current) {
            skipBlur.current = false;
            return;
          }
          if (draft !== value) onCommit(draft);
        }}
        className="w-16 rounded border border-slate-300 px-1.5 py-0.5 text-[11px] text-slate-900 disabled:bg-slate-100"
      />
    </label>
  );
}

function RibbonButton({
  icon: Icon,
  label,
  onClick,
}: {
  icon: typeof Undo2;
  label: string;
  onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} className="flex w-14 flex-col items-center rounded px-1 py-1 text-[10px] hover:bg-white">
      <Icon className="h-4 w-4" />
      {label}
    </button>
  );
}

function ToolChip({
  active,
  onClick,
  icon: Icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: typeof Undo2;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-center rounded py-1 text-[10px] ${active ? "bg-amber-100 text-amber-900" : "hover:bg-slate-100"}`}
    >
      <Icon className="h-4 w-4" />
      {label}
    </button>
  );
}

function FootprintGlyph({ shape }: { shape: "rect" | "l" }) {
  if (shape === "l") {
    return (
      <svg viewBox="0 0 28 28" className="h-7 w-7">
        <path d="M3 3 H16 V12 H25 V25 H3 Z" fill="none" stroke="#111" strokeWidth="2" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 28 28" className="h-7 w-7">
      <rect x="4" y="6" width="20" height="16" fill="none" stroke="#111" strokeWidth="2" />
    </svg>
  );
}