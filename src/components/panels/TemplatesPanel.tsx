"use client";

import { INDIAN_TEMPLATES } from "@/lib/templates";
import { usePlannerStore } from "@/lib/store";

export function TemplatesPanel() {
  const applyTemplate = usePlannerStore((s) => s.applyTemplate);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      <h2 className="mb-2 text-sm font-semibold text-slate-800">BHK templates</h2>
      <p className="mb-2 text-xs text-slate-500">Replace current floor with a starter layout (undo supported).</p>
      <ul className="space-y-2">
        {INDIAN_TEMPLATES.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              onClick={() => {
                if (confirm(`Load “${t.name}”? This replaces rooms on the active floor.`)) {
                  applyTemplate(t.id);
                }
              }}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-left hover:border-orange-300 hover:bg-orange-50/50"
            >
              <div className="text-sm font-medium text-slate-800">{t.name}</div>
              <div className="text-xs text-slate-500">{t.description}</div>
              <div className="mt-1 text-xs text-teal-700">~{t.carpetSqFt} sq ft carpet reference</div>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}