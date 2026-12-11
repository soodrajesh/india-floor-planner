"use client";

import { usePlannerStore } from "@/lib/store/plannerStore";
import { ftToDisplay, pxToFt } from "@/lib/units";
import type { FloorPlan, Selection, UnitSystem } from "@/lib/types";

const MAX_ITEMS = 300;

/**
 * Every item on the floor as a keyboard-reachable list. The canvas is a picture to assistive tech,
 * so this is how someone without a mouse selects an item, then edits it with the status bar and arrow keys.
 * Hidden until it receives focus.
 */
export function OutlineList({ floor, selection, unit }: { floor: FloorPlan; selection: Selection[]; unit: UnitSystem }) {
  const select = usePlannerStore((s) => s.select);
  const rows: Array<{ kind: Selection["kind"]; id: string; label: string }> = [
    ...floor.rooms.map((r) => ({ kind: "room" as const, id: r.id, label: `Room ${r.name}, ${ftToDisplay(pxToFt(r.width), unit)} by ${ftToDisplay(pxToFt(r.height), unit)}` })),
    ...floor.walls.map((w, i) => ({ kind: "wall" as const, id: w.id, label: `Wall ${i + 1}` })),
    ...floor.openings.map((o) => ({ kind: "opening" as const, id: o.id, label: `${o.type === "door" ? "Door" : "Window"} ${o.label ?? ""}`.trim() })),
    ...floor.furniture.map((f) => ({ kind: "furniture" as const, id: f.id, label: `Item ${f.name}` })),
    ...floor.measures.map((m, i) => ({ kind: "measure" as const, id: m.id, label: `Measurement ${i + 1}` })),
  ].slice(0, MAX_ITEMS);
  const picked = new Set(selection.map((s) => `${s.kind}:${s.id}`));

  return (
    <nav aria-label="Items on this floor" className="sr-only focus-within:not-sr-only focus-within:absolute focus-within:left-8 focus-within:top-8 focus-within:z-40 focus-within:max-h-64 focus-within:w-72 focus-within:overflow-y-auto focus-within:rounded focus-within:border focus-within:border-slate-300 focus-within:bg-white focus-within:p-1 focus-within:shadow-lg">
      <ul>
        {rows.map((row) => (
          <li key={`${row.kind}:${row.id}`}>
            <button
              type="button"
              aria-pressed={picked.has(`${row.kind}:${row.id}`)}
              onClick={() => select({ kind: row.kind, id: row.id })}
              className="block w-full rounded px-2 py-1 text-left text-xs hover:bg-amber-50 aria-pressed:bg-amber-100"
            >
              {row.label}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
