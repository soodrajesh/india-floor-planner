"use client";

import { FURNITURE_CATALOG } from "@/lib/constants";
import { usePlannerStore } from "@/lib/store";

export function FurnitureLibrary() {
  const pendingFurnitureId = usePlannerStore((s) => s.pendingFurnitureId);
  const setPendingFurniture = usePlannerStore((s) => s.setPendingFurniture);

  const byCategory = FURNITURE_CATALOG.reduce<Record<string, typeof FURNITURE_CATALOG>>((acc, item) => {
    (acc[item.category] ??= []).push(item);
    return acc;
  }, {});

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      <h2 className="mb-2 text-sm font-semibold text-slate-800">Furniture library</h2>
      <div className="max-h-48 space-y-3 overflow-y-auto">
        {Object.entries(byCategory).map(([category, items]) => (
          <div key={category}>
            <h3 className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">{category}</h3>
            <div className="flex flex-wrap gap-1">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    setPendingFurniture(pendingFurnitureId === item.id ? null : item.id)
                  }
                  className={`rounded-md border px-2 py-1 text-xs ${
                    pendingFurnitureId === item.id
                      ? "border-orange-400 bg-orange-50"
                      : "border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {item.emoji} {item.name}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}