"use client";

import { TemplatePreviewSvg } from "@/components/symbols/PlanSymbol";
import { INDIAN_TEMPLATES } from "@/lib/templates";
import { usePlannerStore } from "@/lib/store";

export function TemplateGallery() {
  const applyTemplate = usePlannerStore((s) => s.applyTemplate);
  const requestFitToPlan = usePlannerStore((s) => s.requestFitToPlan);

  return (
    <div className="space-y-3 p-3">
      <h2 className="text-sm font-bold text-slate-900">Indian home templates</h2>
      <p className="mt-1 text-xs leading-relaxed text-slate-600">
        Start with a scaled layout (carpet-area reference). You can undo after loading or edit every room and
        object.
      </p>

      <ul className="space-y-3">
        {INDIAN_TEMPLATES.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              onClick={() => {
                applyTemplate(t.id);
                requestFitToPlan();
              }}
              className="group w-full overflow-hidden rounded-xl border border-slate-200 bg-white text-left shadow-sm transition hover:border-orange-300 hover:shadow-md"
            >
              <div className="aspect-[4/3] border-b border-slate-100 bg-slate-50 p-2">
                <TemplatePreviewSvg templateId={t.id} rooms={t.rooms} />
              </div>
              <div className="p-3">
                <p className="text-sm font-semibold text-slate-900 group-hover:text-orange-800">{t.name}</p>
                <p className="mt-0.5 text-xs text-slate-500">{t.description}</p>
                <p className="mt-2 text-xs font-medium text-teal-700">~{t.carpetSqFt} sq ft · Click to load</p>
              </div>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
