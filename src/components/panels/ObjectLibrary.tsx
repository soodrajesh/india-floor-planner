"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import {
  CATALOG_CATEGORIES,
  DND_MIME,
  OBJECT_CATALOG,
  type CatalogCategory,
  type CatalogItem,
} from "@/lib/objectCatalog";
import { usePlannerStore } from "@/lib/store";

function DraggableItem({
  item,
  active,
  onSelect,
}: {
  item: CatalogItem;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(DND_MIME, JSON.stringify({ catalogId: item.id }));
        e.dataTransfer.effectAllowed = "copy";
        onSelect();
      }}
      onClick={onSelect}
      className={`flex w-full items-center gap-2 rounded-lg border px-2 py-2 text-left text-xs transition ${
        active
          ? "border-orange-400 bg-orange-50 ring-1 ring-orange-200"
          : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
      }`}
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-slate-100 text-base">
        {item.icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-slate-800">{item.name}</span>
        <span className="text-slate-500">
          {item.widthFt}′ × {item.heightFt}′
        </span>
      </span>
    </button>
  );
}

export function ObjectLibrary() {
  const placementCatalogId = usePlannerStore((s) => s.placementCatalogId);
  const setPlacementCatalogId = usePlannerStore((s) => s.setPlacementCatalogId);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CatalogCategory | "All">("All");

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return OBJECT_CATALOG.filter((item) => {
      if (category !== "All" && item.category !== category) return false;
      if (!q) return true;
      return item.name.toLowerCase().includes(q) || item.category.toLowerCase().includes(q);
    });
  }, [query, category]);

  return (
    <section className="flex min-h-0 flex-col rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 p-3">
        <h2 className="text-sm font-semibold text-slate-800">Objects</h2>
        <p className="mt-1 text-[11px] leading-snug text-slate-500">
          Drag onto the plan or click an object, then click the canvas. Doors/windows snap to room edges when
          enabled.
        </p>
        <div className="relative mt-2">
          <Search className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search objects…"
            className="w-full rounded-lg border border-slate-200 py-1.5 pl-7 pr-2 text-xs"
          />
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          <FilterChip label="All" active={category === "All"} onClick={() => setCategory("All")} />
          {CATALOG_CATEGORIES.map((c) => (
            <FilterChip key={c} label={c} active={category === c} onClick={() => setCategory(c)} />
          ))}
        </div>
      </div>
      <div className="max-h-[min(52vh,520px)] flex-1 space-y-1 overflow-y-auto p-2">
        {items.map((item) => (
          <DraggableItem
            key={item.id}
            item={item}
            active={placementCatalogId === item.id}
            onSelect={() =>
              setPlacementCatalogId(placementCatalogId === item.id ? null : item.id)
            }
          />
        ))}
        {!items.length && (
          <p className="px-2 py-4 text-center text-xs text-slate-500">No objects match your search.</p>
        )}
      </div>
    </section>
  );
}

function FilterChip({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
        active ? "bg-orange-100 text-orange-800" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
      }`}
    >
      {label}
    </button>
  );
}
