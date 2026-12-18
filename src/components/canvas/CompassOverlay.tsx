/** Vastu compass pinned to the corner of the canvas. The needle turns with the project's north angle. */
export function CompassOverlay({ northAngle }: { northAngle: number }) {
  return (
    <div className="pointer-events-none absolute right-3 top-3 z-10 desk:top-8 flex items-center gap-2 rounded-md bg-white/90 px-2 py-1 text-[10px] text-teal-800 shadow">
      <svg width="44" height="44" viewBox="-22 -22 44 44" aria-hidden>
        <circle r="20" fill="none" stroke="#0f766e" strokeWidth="1.5" />
        <g transform={`rotate(${northAngle})`}>
          <path d="M0 -17 L5 3 L0 0 L-5 3 Z" fill="#0f766e" />
          <text y="-9" x="7" fontSize="8" fontWeight="700" fill="#0f766e">
            N
          </text>
        </g>
      </svg>
      <span className="hidden sm:inline">Vastu compass · north {Math.round(northAngle)}°</span>
    </div>
  );
}
