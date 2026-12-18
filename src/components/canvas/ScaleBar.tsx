import { PX_PER_FT } from "@/lib/constants";
import { ftToDisplay } from "@/lib/units";
import type { UnitSystem } from "@/lib/types";

const FT_STEPS = [1, 2, 5, 10, 20, 50, 100];
const M_STEPS = [0.5, 1, 2, 5, 10, 20, 50];

/** A bar that is a round length wide at the current zoom, so scale reads at a glance. */
export function ScaleBar({ scale, unit }: { scale: number; unit: UnitSystem }) {
  const pxPerUnit = unit === "ft" ? PX_PER_FT * scale : (PX_PER_FT / 0.3048) * scale;
  const steps = unit === "ft" ? FT_STEPS : M_STEPS;
  const pick = [...steps].reverse().find((s) => s * pxPerUnit <= 140) ?? steps[0];
  const ft = unit === "ft" ? pick : pick / 0.3048;
  return (
    <div className="pointer-events-none absolute bottom-16 left-3 z-20 desk:bottom-10 desk:left-8 flex flex-col text-[10px] text-slate-700" aria-hidden>
      <span>{ftToDisplay(ft, unit)}</span>
      <span className="block h-1.5 border-x-2 border-b-2 border-slate-700" style={{ width: Math.max(12, pick * pxPerUnit) }} />
    </div>
  );
}
