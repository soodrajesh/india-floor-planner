import type { CatalogItem } from "@/lib/catalog/objectCatalog";

/**
 * Electrical point kinds for an Indian home.
 *
 * Indian practice splits sockets by rating: 6 A (older drawings say 5 A) for light loads
 * such as TV, chargers and table fans, and 16 A (older: 15 A) for heavy loads such as the
 * fridge, microwave, iron and washing machine. AC and geyser get their own 16 A point or
 * dedicated line and their own MCB.
 */
export type PointKind =
  | "light"
  | "wall-light"
  | "fan"
  | "exhaust"
  | "switchboard"
  | "socket-6a"
  | "socket-16a"
  | "ac"
  | "geyser"
  | "tv"
  | "db"
  | "bell";

/** Which breaker group a point belongs on. */
export type CircuitGroup = "lighting" | "power" | "ac" | "geyser" | "none";

export interface PointDef {
  kind: PointKind;
  catalogId: string;
  name: string;
  /** Short label for reports. */
  label: string;
  widthFt: number;
  heightFt: number;
  circuit: CircuitGroup;
  /** Sits on a wall (placed at the room edge) rather than on the ceiling. */
  onWall: boolean;
}

export const POINT_DEFS: PointDef[] = [
  { kind: "light", catalogId: "el-light", name: "Light point", label: "Light", widthFt: 0.9, heightFt: 0.9, circuit: "lighting", onWall: false },
  { kind: "wall-light", catalogId: "el-wall-light", name: "Wall light / bracket point", label: "Wall light", widthFt: 0.7, heightFt: 0.7, circuit: "lighting", onWall: true },
  { kind: "fan", catalogId: "el-fan", name: "Ceiling fan point", label: "Fan", widthFt: 1.1, heightFt: 1.1, circuit: "lighting", onWall: false },
  { kind: "exhaust", catalogId: "el-exhaust", name: "Exhaust fan point", label: "Exhaust fan", widthFt: 0.9, heightFt: 0.9, circuit: "lighting", onWall: true },
  { kind: "switchboard", catalogId: "el-switchboard", name: "Switch board", label: "Switch board", widthFt: 1, heightFt: 0.42, circuit: "none", onWall: true },
  { kind: "socket-6a", catalogId: "el-socket-6a", name: "6 A socket (light power)", label: "6 A socket", widthFt: 0.67, heightFt: 0.67, circuit: "lighting", onWall: true },
  { kind: "socket-16a", catalogId: "el-socket-16a", name: "16 A socket (heavy power)", label: "16 A socket", widthFt: 0.67, heightFt: 0.67, circuit: "power", onWall: true },
  { kind: "ac", catalogId: "el-ac", name: "AC point (dedicated)", label: "AC point", widthFt: 0.83, heightFt: 0.83, circuit: "ac", onWall: true },
  { kind: "geyser", catalogId: "el-geyser", name: "Geyser point (dedicated)", label: "Geyser point", widthFt: 0.83, heightFt: 0.83, circuit: "geyser", onWall: true },
  { kind: "tv", catalogId: "el-tv", name: "TV / data point", label: "TV / data", widthFt: 0.83, heightFt: 0.67, circuit: "none", onWall: true },
  { kind: "db", catalogId: "el-db", name: "Distribution board (MCB + RCCB)", label: "DB", widthFt: 1.17, heightFt: 0.83, circuit: "none", onWall: true },
  { kind: "bell", catalogId: "el-bell", name: "Call bell point", label: "Call bell", widthFt: 0.67, heightFt: 0.67, circuit: "none", onWall: true },
];

export const WIRING_GROUP = "wiring";

export const WIRING_CATALOG: CatalogItem[] = POINT_DEFS.map((d) => ({
  id: d.catalogId,
  name: d.name,
  category: "Utility",
  kind: "furniture",
  widthFt: d.widthFt,
  heightFt: d.heightFt,
  icon: "",
  fill: "#ffffff",
  symbolGroup: WIRING_GROUP,
  symbolFile: `/symbols/india/${d.catalogId}.svg`,
}));

/** Existing catalog items that are also electrical points, so a drawn plan counts without re-placing them. */
const ALIASES: Record<string, PointKind> = {
  "ceiling-fan": "fan",
  "exhaust-fan": "exhaust",
  "light-flush": "light",
  "light-recessed": "light",
  "light-pendant": "light",
  "light-linear": "light",
  "light-sconce": "wall-light",
  "ac-unit": "ac",
  geyser: "geyser",
  "electric-water-heater": "geyser",
  "electric-panel": "db",
};

const BY_CATALOG_ID = new Map<string, PointKind>([...POINT_DEFS.map((d) => [d.catalogId, d.kind] as const), ...Object.entries(ALIASES)]);

export const POINT_BY_KIND = new Map(POINT_DEFS.map((d) => [d.kind, d]));

export function pointKindOf(catalogId: string): PointKind | null {
  return BY_CATALOG_ID.get(catalogId) ?? null;
}
