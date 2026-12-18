import { PX_PER_FT } from "@/lib/constants";

/** Foot rulers along the top and left edges, following pan and zoom. */
export function Rulers({
  width,
  height,
  scale,
  origin,
}: {
  width: number;
  height: number;
  scale: number;
  origin: { x: number; y: number };
}) {
  const ticks: number[] = [];
  const foot = PX_PER_FT * scale;
  if (foot > 0) {
    const startPx = Math.min(-origin.x, -origin.y);
    const endPx = Math.max(width - origin.x, height - origin.y);
    const first = Math.max(-200, Math.floor(startPx / foot / 2) * 2 - 2);
    const last = Math.min(400, Math.ceil(endPx / foot / 2) * 2 + 2);
    for (let ft = first; ft <= last; ft += 2) ticks.push(ft);
  }
  return (
    <div className="pointer-events-none absolute inset-0 z-10 hidden desk:block" aria-hidden>
      <div className="absolute left-0 right-0 top-0 h-5 bg-white/90 text-[10px] text-slate-600">
        {ticks.map((ft) => {
          const x = origin.x + ft * foot;
          if (x < 8 || x > width - 8) return null;
          return (
            <span key={`t-${ft}`} className="absolute top-0.5" style={{ left: x }}>
              {ft}
            </span>
          );
        })}
      </div>
      <div className="absolute bottom-0 left-0 top-5 w-6 bg-white/90 text-[10px] text-slate-600">
        {ticks.map((ft) => {
          const y = origin.y + ft * foot;
          if (y < 20 || y > height - 8) return null;
          return (
            <span key={`l-${ft}`} className="absolute left-0.5" style={{ top: y }}>
              {ft}
            </span>
          );
        })}
      </div>
    </div>
  );
}
