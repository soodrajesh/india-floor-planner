"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { clientToWorld } from "@/components/canvas/viewport";
import { CatalogSymbolPreview } from "@/components/symbols/PlanSymbol";
import { OBJECT_CATALOG } from "@/lib/catalog/objectCatalog";
import { ROOM_FOOTPRINTS, SYMBOL_LIBRARIES } from "@/lib/catalog/symbolLibraries";
import { usePlannerStore } from "@/lib/store/plannerStore";

type LibraryId = (typeof SYMBOL_LIBRARIES)[number]["id"];

type Ghost =
  | { kind: "catalog"; catalogId: string; label: string; x: number; y: number }
  | { kind: "footprint"; widthFt: number; heightFt: number; shape: "rect" | "l"; label: string; x: number; y: number };

/** Pixels the pointer must travel before a press counts as a drag rather than a click. */
const DRAG_THRESHOLD = 4;

function FootprintGlyph({ shape }: { shape: "rect" | "l" }) {
  return (
    <svg viewBox="0 0 28 28" className="h-7 w-7" aria-hidden>
      {shape === "l" ? (
        <path d="M3 3 H16 V12 H25 V25 H3 Z" fill="none" stroke="#111" strokeWidth="2" />
      ) : (
        <rect x="4" y="6" width="20" height="16" fill="none" stroke="#111" strokeWidth="2" />
      )}
    </svg>
  );
}

export function SymbolPalette() {
  const [library, setLibrary] = useState<LibraryId>("rooms");
  const [query, setQuery] = useState("");
  const [ghost, setGhost] = useState<Ghost | null>(null);
  const drag = useRef<(Ghost & { startX: number; startY: number; moved: boolean }) | null>(null);
  const suppressClick = useRef(false);
  const stopListening = useRef<(() => void) | null>(null);

  useEffect(() => () => stopListening.current?.(), []);

  const catalogItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (library === "rooms") return [];
    return OBJECT_CATALOG.filter((item) => (item.symbolGroup ?? item.category.toLowerCase()) === library && (!q || item.name.toLowerCase().includes(q)));
  }, [library, query]);

  const footprints = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ROOM_FOOTPRINTS.filter((f) => !q || f.label.toLowerCase().includes(q));
  }, [query]);

  const endDrag = (clientX: number, clientY: number) => {
    const current = drag.current;
    drag.current = null;
    setGhost(null);
    if (!current?.moved) return;
    // The click that follows a drag must not also arm the symbol.
    suppressClick.current = true;
    setTimeout(() => {
      suppressClick.current = false;
    }, 0);
    const world = clientToWorld(clientX, clientY);
    if (!world) return;
    const store = usePlannerStore.getState();
    if (current.kind === "footprint") store.placeFootprint(current.widthFt, current.heightFt, world.x, world.y, current.shape);
    else store.placeCatalogAt(world.x, world.y, current.catalogId);
  };

  const beginDrag = (e: React.PointerEvent, next: Ghost) => {
    if (e.button !== 0) return;
    e.preventDefault();
    stopListening.current?.();
    drag.current = { ...next, startX: e.clientX, startY: e.clientY, moved: false };
    setGhost(next);
    const pointerId = e.pointerId;
    const move = (ev: PointerEvent) => {
      const current = drag.current;
      if (!current || ev.pointerId !== pointerId) return;
      if (Math.hypot(ev.clientX - current.startX, ev.clientY - current.startY) > DRAG_THRESHOLD) current.moved = true;
      setGhost((g) => (g ? { ...g, x: ev.clientX, y: ev.clientY } : g));
    };
    const cleanup = () => {
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      stopListening.current = null;
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
      endDrag(ev.clientX, ev.clientY);
    };
    stopListening.current = cleanup;
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
  };

  return (
    <>
      <div className="border-t border-slate-200 px-3 py-2 text-xs font-semibold">Symbols</div>
      <div className="px-2">
        <div className="relative">
          <Search className="absolute left-2 top-2 h-3.5 w-3.5 text-slate-400" aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search for symbols…"
            aria-label="Search symbols"
            className="w-full rounded border border-slate-300 py-1.5 pl-7 pr-2 text-xs"
          />
        </div>
        <select
          value={library}
          onChange={(e) => setLibrary(e.target.value as LibraryId)}
          aria-label="Symbol library"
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
                  beginDrag(e, { kind: "footprint", widthFt: fp.widthFt, heightFt: fp.heightFt, shape: fp.shape, label: fp.label, x: e.clientX, y: e.clientY })
                }
                onClick={() => {
                  if (suppressClick.current) return;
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
                onPointerDown={(e) => beginDrag(e, { kind: "catalog", catalogId: item.id, label: item.name, x: e.clientX, y: e.clientY })}
                onClick={() => {
                  if (suppressClick.current) return;
                  usePlannerStore.getState().setPlacementCatalogId(item.id);
                }}
                className="flex h-20 flex-col items-center justify-center rounded border border-slate-200 bg-white px-1 hover:border-amber-400"
              >
                <CatalogSymbolPreview catalogId={item.id} className="h-10 w-full" />
                <span className="mt-1 line-clamp-2 text-center text-[10px] leading-tight">{item.name}</span>
              </button>
            ))}
            {catalogItems.length === 0 && <p className="col-span-2 py-4 text-center text-xs text-slate-500">No symbols match.</p>}
          </div>
        )}
      </div>

      {ghost && (
        <div
          className="pointer-events-none fixed z-50 rounded bg-amber-300 px-2 py-1 text-xs font-medium text-slate-900 shadow"
          style={{ left: ghost.x + 12, top: ghost.y + 12 }}
        >
          {ghost.label}
        </div>
      )}
    </>
  );
}
