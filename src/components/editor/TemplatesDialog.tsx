"use client";

import { useMemo, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { applyTemplateWithConfirm } from "@/components/editor/templateActions";
import { PX_PER_FT, ROOM_PRESETS } from "@/lib/constants";
import { INDIAN_TEMPLATES, type LayoutTemplate } from "@/lib/plans/templates";

const COLOR = Object.fromEntries(ROOM_PRESETS.map((p) => [p.type, p.color]));

/** Every floor of a template, drawn to one common scale so floors can be compared. */
function Preview({ template }: { template: LayoutTemplate }) {
  const extent = useMemo(() => {
    let w = 0;
    let h = 0;
    for (const f of template.floors) for (const r of f.rooms) {
      w = Math.max(w, (r.x + r.width) / PX_PER_FT);
      h = Math.max(h, (r.y + r.height) / PX_PER_FT);
    }
    return { w, h };
  }, [template]);
  const n = template.floors.length;
  const gap = 3;
  const totalW = extent.w * n + gap * (n - 1);
  return (
    <svg viewBox={`-1 -1 ${totalW + 2} ${extent.h + 6}`} className="h-36 w-full" role="img" aria-label={`${template.name} floor plan preview`}>
      {template.floors.map((floor, i) => (
        <g key={floor.name} transform={`translate(${i * (extent.w + gap)} 0)`}>
          {floor.rooms.map((r, j) => (
            <rect
              key={j}
              x={r.x / PX_PER_FT}
              y={r.y / PX_PER_FT}
              width={r.width / PX_PER_FT}
              height={r.height / PX_PER_FT}
              fill={r.name === "Passage" || r.name === "Landing" ? "#f1f5f9" : (COLOR[r.type] ?? "#f8fafc")}
              stroke="#334155"
              strokeWidth={0.35}
            />
          ))}
          {n > 1 && (
            <text x={extent.w / 2} y={extent.h + 4} fontSize={2.6} textAnchor="middle" fill="#475569">
              {floor.name.replace(" Floor", "")}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

const BHK = ["All", "1 BHK or less", "2 BHK", "3 BHK", "4 BHK"] as const;
const KIND = ["All", "Flats", "Houses"] as const;

export function TemplatesDialog({ onClose }: { onClose: () => void }) {
  const [kind, setKind] = useState<(typeof KIND)[number]>("All");
  const [bhk, setBhk] = useState<(typeof BHK)[number]>("All");

  const shown = INDIAN_TEMPLATES.filter((t) => {
    if (kind === "Flats" && t.category !== "flat") return false;
    if (kind === "Houses" && t.category !== "house") return false;
    if (bhk === "1 BHK or less") return t.bhk <= 1;
    if (bhk !== "All") return t.bhk === Number(bhk[0]);
    return true;
  });

  const chip = (active: boolean) => `rounded-full border px-3 py-1 text-xs font-medium ${active ? "border-amber-500 bg-amber-100 text-amber-900" : "border-slate-300 hover:bg-slate-50"}`;

  return (
    <Modal title="Home templates" onClose={onClose} wide>
      <p className="mb-3 text-xs text-slate-600">
        Typical Indian layouts to start from, sized to the usual minimum room dimensions. Bye-laws, setbacks and site conditions differ, so adapt them with an architect before building.
      </p>
      <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Filters">
        {KIND.map((k) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={chip(kind === k)}>
            {k}
          </button>
        ))}
        <span className="mx-1 w-px bg-slate-200" aria-hidden />
        {BHK.map((b) => (
          <button key={b} type="button" aria-pressed={bhk === b} onClick={() => setBhk(b)} className={chip(bhk === b)}>
            {b}
          </button>
        ))}
      </div>
      {shown.length === 0 && <p className="py-8 text-center text-slate-600">No templates match.</p>}
      <ul className="grid gap-3 sm:grid-cols-2">
        {shown.map((t) => (
          <li key={t.id} className="flex flex-col rounded-lg border border-slate-200 p-3">
            <Preview template={t} />
            <h3 className="mt-2 text-sm font-semibold">{t.name}</h3>
            <p className="mt-0.5 text-xs text-slate-600">
              {t.levels} · {t.bedrooms} bedroom{t.bedrooms === 1 ? "" : "s"} · {Math.round(t.totalSqFt).toLocaleString()} sq ft of rooms
            </p>
            <p className="mt-1 flex-1 text-xs text-slate-700">{t.description}</p>
            <button
              type="button"
              onClick={async () => {
                if (await applyTemplateWithConfirm(t.id)) onClose();
              }}
              className="mt-2 rounded bg-amber-400 px-3 py-1.5 text-sm font-semibold text-slate-900 hover:bg-amber-300"
            >
              Use {t.name}
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
