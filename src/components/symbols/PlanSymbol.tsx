"use client";

import { ROOM_PRESETS } from "@/lib/constants";
import { getCatalogItem, symbolSrcFor } from "@/lib/objectCatalog";
import type { Opening } from "@/lib/types";

/** Scaled preview for palette / drag ghost (feet → SVG units in box) */
export function CatalogSymbolPreview({
  catalogId,
  className,
}: {
  catalogId: string;
  className?: string;
}) {
  const item = getCatalogItem(catalogId);
  const src = symbolSrcFor(catalogId);
  if (src) {
    return <img src={src} alt="" draggable={false} className={`pointer-events-none ${className ?? "h-10 w-full object-contain"}`} />;
  }
  if (!item) return null;
  const aspect = item.widthFt / Math.max(item.heightFt, 0.25);
  const w = 56;
  const h = Math.max(28, Math.min(48, w / aspect));

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className={`pointer-events-none ${className ?? ""}`}
      aria-hidden
    >
      <SymbolBody catalogId={catalogId} width={w} height={h} />
    </svg>
  );
}

export function TemplatePreviewSvg({
  templateId,
  rooms,
}: {
  templateId: string;
  rooms: Array<{ x: number; y: number; width: number; height: number; type: string }>;
}) {
  let maxX = 1;
  let maxY = 1;
  for (const r of rooms) {
    maxX = Math.max(maxX, r.x + r.width);
    maxY = Math.max(maxY, r.y + r.height);
  }
  const vw = 120;
  const vh = 90;

  return (
    <svg viewBox={`0 0 ${vw} ${vh}`} className="h-full w-full" aria-hidden>
      <rect x={0} y={0} width={vw} height={vh} fill="#f8fafc" rx={4} />
      {rooms.map((r, i) => {
        const color = ROOM_PRESETS.find((p) => p.type === r.type)?.color ?? "#e2e8f0";
        return (
          <rect
            key={`${templateId}-${i}`}
            x={(r.x / maxX) * (vw - 8) + 4}
            y={(r.y / maxY) * (vh - 8) + 4}
            width={(r.width / maxX) * (vw - 8)}
            height={(r.height / maxY) * (vh - 8)}
            fill={color}
            stroke="#94a3b8"
            strokeWidth={0.5}
            rx={1}
          />
        );
      })}
    </svg>
  );
}

function SymbolBody({
  catalogId,
  width,
  height,
}: {
  catalogId: string;
  width: number;
  height: number;
}) {
  const item = getCatalogItem(catalogId);
  if (!item) return null;

  if (item.kind === "room") {
    const color = ROOM_PRESETS.find((p) => p.type === item.roomType)?.color ?? "#dbeafe";
    return (
      <>
        <rect x={1} y={1} width={width - 2} height={height - 2} fill={color} stroke="#64748b" strokeWidth={1} rx={2} />
        <text x={width / 2} y={height / 2} textAnchor="middle" dominantBaseline="middle" fontSize={8} fill="#334155">
          {item.name.split(" ")[0]}
        </text>
      </>
    );
  }

  if (item.kind === "opening") {
    const op: Opening = {
      id: "p",
      catalogId,
      type: item.openingType!,
      style: item.openingStyle,
      x: 0,
      y: 0,
      width: width - 4,
      rotation: 0,
    };
    return (
      <g transform={`translate(2, ${height / 2})`}>
        <OpeningMini opening={op} />
      </g>
    );
  }

  const fill = item.fill ?? "#fff7ed";
  return (
    <>
      <rect x={2} y={2} width={width - 4} height={height - 4} fill={fill} stroke="#c2410c" strokeWidth={1} rx={2} />
      <FurnitureMini catalogId={catalogId} w={width - 8} h={height - 8} />
    </>
  );
}

function OpeningMini({ opening }: { opening: Opening }) {
  const w = opening.width;
  const isDoor = opening.type === "door";
  return (
    <>
      <rect x={0} y={-4} width={w} height={8} fill={isDoor ? "#a16207" : "#38bdf8"} stroke="#1e293b" strokeWidth={0.5} />
      {isDoor && (
        <path
          d={`M 0 0 Q ${w * 0.45} ${-w * 0.35} ${w} 0`}
          fill="none"
          stroke="#78350f"
          strokeWidth={0.5}
          strokeDasharray="2 1"
        />
      )}
    </>
  );
}

function FurnitureMini({ catalogId, w, h }: { catalogId: string; w: number; h: number }) {
  const cx = w / 2 + 4;
  const cy = h / 2;
  if (catalogId.includes("bed")) {
    return (
      <>
        <rect x={4} y={4} width={w} height={h} fill="#fdf2f8" stroke="#9d174d" strokeWidth={0.6} rx={1} />
        <rect x={6} y={6} width={w * 0.35} height={h - 4} fill="#fce7f3" stroke="#9d174d" strokeWidth={0.4} />
      </>
    );
  }
  if (catalogId.includes("sofa")) {
    return (
      <>
        <rect x={4} y={cy} width={w} height={h * 0.45} fill="#fed7aa" stroke="#9a3412" strokeWidth={0.6} rx={2} />
        <rect x={4} y={cy - 2} width={w * 0.22} height={h * 0.5} fill="#fdba74" stroke="#9a3412" strokeWidth={0.4} rx={1} />
        <rect x={4 + w * 0.78} y={cy - 2} width={w * 0.22} height={h * 0.5} fill="#fdba74" stroke="#9a3412" strokeWidth={0.4} rx={1} />
      </>
    );
  }
  if (catalogId.includes("toilet") || catalogId.includes("shower") || catalogId.includes("bathtub")) {
    return <ellipse cx={cx} cy={cy + 2} rx={w * 0.35} ry={h * 0.35} fill="#e0f2fe" stroke="#0369a1" strokeWidth={0.6} />;
  }
  return <text x={cx} y={cy + 3} textAnchor="middle" fontSize={14}>{getCatalogItem(catalogId)?.icon}</text>;
}

export { SymbolBody };