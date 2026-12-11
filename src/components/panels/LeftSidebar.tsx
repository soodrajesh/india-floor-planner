"use client";

import { useMemo, useState } from "react";
import {
  Hand,
  LayoutTemplate,
  Minus,
  MousePointer2,
  Package,
  Ruler,
  Search,
} from "lucide-react";
import { CatalogSymbolPreview } from "@/components/symbols/PlanSymbol";
import { TemplateGallery } from "@/components/panels/TemplateGallery";
import {
  CATALOG_CATEGORIES,
  DND_MIME,
  OBJECT_CATALOG,
  type CatalogCategory,
} from "@/lib/objectCatalog";
import { TOOL_HINTS } from "@/lib/constants";
import { usePlannerStore } from "@/lib/store";
import type { Tool } from "@/lib/types";

const QUICK_TOOLS: { id: Tool; icon: typeof MousePointer2; label: string }[] = [
  { id: "select", icon: MousePointer2, label: "Select" },
  { id: "wall", icon: Minus, label: "Wall" },
  { id: "measure", icon: Ruler, label: "Measure" },
  { id: "pan", icon: Hand, label: "Pan" },
];

type SidebarTab = "templates" | "objects";

export function LeftSidebar() {
  const [tab, setTab] = useState<SidebarTab>("templates");
  const tool = usePlannerStore((s) => s.tool);
  const setTool = usePlannerStore((s) => s.setTool);
  const rooms = usePlannerStore((s) => s.activeFloor().rooms.length);
  const placementCatalogId = usePlannerStore((s) => s.placementCatalogId);
  const setPlacementCatalogId = usePlannerStore((s) => s.setPlacementCatalogId);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CatalogCategory | "All">("All");

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return OBJECT_CATALOG.filter((item) => {
      if (category !== "All" && item.category !== category) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  return (
    <aside className="flex h-full w-[300px] shrink-0 flex-col border-r border-slate-200 bg-white">
      <div className="border-b border-slate-100 px-3 py-2">
        <div className="mb-2 flex gap-1">
          {QUICK_TOOLS.map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              type="button"
              title={TOOL_HINTS[id]}
              onClick={() => setTool(id)}
              className={`flex flex-1 flex-col items-center gap-0.5 rounded-lg py-2 text-[10px] font-medium ${
                tool === id ? "bg-orange-100 text-orange-900" : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>
        <div className="flex rounded-lg bg-slate-100 p-0.5">
          <TabButton active={tab === "templates"} onClick={() => setTab("templates")} icon={LayoutTemplate}>
            Templates
          </TabButton>
          <TabButton active={tab === "objects"} onClick={() => setTab("objects")} icon={Package}>
            Objects
          </TabButton>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {tab === "templates" ? (
          <TemplateGallery />
        ) : (
          <div className="p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search doors, beds, kitchen…"
                className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-2 text-sm"
              />
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
              <Chip label="All" active={category === "All"} onClick={() => setCategory("All")} />
              {CATALOG_CATEGORIES.map((c) => (
                <Chip key={c} label={c} active={category === c} onClick={() => setCategory(c)} />
              ))}
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Drag onto the plan or click a tile, then click the canvas. Sizes are in feet at plan scale.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(DND_MIME, JSON.stringify({ catalogId: item.id }));
                    e.dataTransfer.effectAllowed = "copy";
                    setPlacementCatalogId(item.id);
                  }}
                  onClick={() =>
                    setPlacementCatalogId(placementCatalogId === item.id ? null : item.id)
                  }
                  className={`flex flex-col rounded-xl border p-2 text-left transition ${
                    placementCatalogId === item.id
                      ? "border-orange-400 bg-orange-50 ring-2 ring-orange-200"
                      : "border-slate-200 hover:border-slate-300 hover:shadow-sm"
                  }`}
                >
                  <div className="flex h-16 items-center justify-center rounded-lg bg-slate-50">
                    <CatalogSymbolPreview catalogId={item.id} className="h-14 w-full max-w-[88px]" />
                  </div>
                  <span className="mt-2 line-clamp-2 text-xs font-semibold text-slate-800">{item.name}</span>
                  <span className="text-[10px] text-slate-500">
                    {item.widthFt}′ × {item.heightFt}′
                  </span>
                </button>
              ))}
            </div>
            {!items.length && (
              <p className="py-8 text-center text-sm text-slate-500">No matching objects.</p>
            )}
          </div>
        )}
      </div>

      {rooms === 0 && tab === "objects" && (
        <div className="border-t border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          Tip: open <button type="button" className="font-semibold underline" onClick={() => setTab("templates")}>Templates</button> first for a full BHK layout.
        </div>
      )}
    </aside>
  );
}

function TabButton({
  active,
  onClick,
  icon: Icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: typeof Package;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold ${
        active ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
      }`}
    >
      <Icon className="h-3.5 w-3.5" />
      {children}
    </button>
  );
}

function Chip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
        active ? "bg-orange-100 text-orange-800" : "bg-slate-100 text-slate-600"
      }`}
    >
      {label}
    </button>
  );
}
