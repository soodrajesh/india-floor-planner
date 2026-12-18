import { PX_PER_FT } from "@/lib/constants";
import { controlLines } from "@/lib/electrical/lines";
import { pointKindOf, type PointKind } from "@/lib/electrical/points";
import { pointInRoom } from "@/lib/electrical/inventory";
import { rotatePoint } from "@/lib/geometry/transform";
import { symbolSrcFor } from "@/lib/catalog/objectCatalog";
import { prism, quad, Soup, tri, type Pt } from "./soup";

/** A flat picture of a plan symbol, laid on top of its 3D object so the model matches the drawing. Corners run top-left, top-right, bottom-right, bottom-left, in feet. */
export interface Decal {
  src: string;
  corners: [Pt, Pt, Pt, Pt];
  y: number;
}
import type { FloorPlan, FurniturePiece, Layers } from "@/lib/types";

/**
 * Every placed symbol becomes a small solid that reads as what it is: a bed has a frame, mattress, headboard and pillows,
 * a toilet has a tank and bowl, a stove has burners. Plan symbols are drawn with their back at the top edge, so each shape
 * is described in the symbol's own space: u across (0 left to 1 right), v from back (0) to front (1), heights in feet.
 * Symbols with no specific shape still render as a plain block, so nothing placed ever vanishes.
 */

const WOOD = "#9a6b45";
const DARK_WOOD = "#6f4a2f";
const WHITE = "#f4f4f2";
const FABRIC = "#b07f5d";
const STEEL = "#9ca3af";
const GREEN = "#3f8f4f";

type Rule = (b: Builder) => void;

const ft = (px: number) => px / PX_PER_FT;

class Builder {
  readonly cx: number;
  readonly cy: number;
  /** Footprint in feet. */
  readonly w: number;
  readonly d: number;
  /** Highest point built, above the floor. */
  top = 0;
  /** Every block built, for tests that check nothing hangs in the air. */
  readonly parts: Array<{ u0: number; u1: number; v0: number; v1: number; y0: number; y1: number }> = [];
  /** Where the symbol picture sits, when a shape has a lower main surface than its highest point. */
  decalY?: number;
  constructor(
    private readonly soup: Soup,
    readonly p: FurniturePiece,
    readonly y: number,
    readonly wallH: number,
  ) {
    this.cx = p.x + p.width / 2;
    this.cy = p.y + p.height / 2;
    this.w = ft(p.width);
    this.d = ft(p.height);
  }

  /** Symbol-space point to world feet. */
  pt(u: number, v: number): Pt {
    const uu = this.p.flipX ? 1 - u : u;
    const vv = this.p.flipY ? 1 - v : v;
    const r = rotatePoint({ x: this.p.x + uu * this.p.width, y: this.p.y + vv * this.p.height }, { x: this.cx, y: this.cy }, this.p.rotation);
    return { x: ft(r.x), y: ft(r.y) };
  }

  box(u0: number, u1: number, v0: number, v1: number, y0: number, y1: number, color: string) {
    if (y1 <= y0 || u1 <= u0 || v1 <= v0) return;
    this.top = Math.max(this.top, y1);
    this.parts.push({ u0, u1, v0, v1, y0, y1 });
    this.soup.add("object", color, prism([this.pt(u0, v0), this.pt(u1, v0), this.pt(u1, v1), this.pt(u0, v1)], this.y + y0, this.y + y1));
  }

  /** An upright cylinder (or ellipse) centred at (u, v) with radii as fractions of the footprint. */
  cyl(u: number, v: number, ru: number, rv: number, y0: number, y1: number, color: string, n = 18) {
    if (y1 <= y0) return;
    this.top = Math.max(this.top, y1);
    this.parts.push({ u0: u - ru, u1: u + ru, v0: v - rv, v1: v + rv, y0, y1 });
    const ring = Array.from({ length: n }, (_, i) => this.pt(u + ru * Math.cos((i / n) * 2 * Math.PI), v + rv * Math.sin((i / n) * 2 * Math.PI)));
    const a = this.y + y0;
    const b = this.y + y1;
    const out: number[] = [];
    const c0 = this.pt(u, v);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      out.push(...quad([ring[i].x, a, ring[i].y], [ring[j].x, a, ring[j].y], [ring[j].x, b, ring[j].y], [ring[i].x, b, ring[i].y]));
      out.push(...tri([c0.x, b, c0.y], [ring[i].x, b, ring[i].y], [ring[j].x, b, ring[j].y]));
    }
    this.soup.add("object", color, out);
  }

  /** Four thin legs under a top at height `top`. */
  legs(inset: number, top: number, color: string, thick = 0.06) {
    // Legs at least about 3 in square, however big the table, so they read as legs and not threads.
    const tu = Math.max(thick, 0.13 / Math.max(this.w, 0.5));
    const tv = Math.max(thick, 0.13 / Math.max(this.d, 0.5));
    for (const [u, v] of [[inset, inset], [1 - inset, inset], [inset, 1 - inset], [1 - inset, 1 - inset]]) this.box(u - tu, u + tu, v - tv, v + tv, 0, top, color);
  }

  get round(): boolean {
    return Math.abs(this.w - this.d) < 0.15 * Math.max(this.w, this.d);
  }
}

const sofa: Rule = (b) => {
  b.box(0, 1, 0, 1, 0, 1.4, DARK_WOOD);
  b.box(0.1, 0.9, 0.3, 0.98, 1.4, 1.9, FABRIC); // seat cushions
  b.box(0, 1, 0, 0.3, 1.4, 3, FABRIC); // back
  b.box(0, 0.1, 0.1, 1, 1.4, 2.5, FABRIC); // arms
  b.box(0.9, 1, 0.1, 1, 1.4, 2.5, FABRIC);
  b.decalY = 1.93;
};
const armchair: Rule = (b) => {
  b.box(0, 1, 0, 1, 0, 1.3, DARK_WOOD);
  b.box(0.12, 0.88, 0.3, 0.98, 1.3, 1.8, FABRIC);
  b.box(0, 1, 0, 0.3, 1.3, 2.8, FABRIC);
  b.box(0, 0.14, 0.1, 1, 1.3, 2.3, FABRIC);
  b.box(0.86, 1, 0.1, 1, 1.3, 2.3, FABRIC);
  b.decalY = 1.83;
};
const bed: Rule = (b) => {
  b.box(0, 1, 0, 1, 0, 1.2, WOOD);
  b.box(0.03, 0.97, 0.06, 0.99, 1.2, 2.1, "#ece6da"); // mattress, about 26 in off the floor
  b.box(0, 1, 0, 0.05, 0, 3.6, DARK_WOOD); // headboard
  if (b.w > 4) {
    b.box(0.08, 0.45, 0.08, 0.27, 2.1, 2.45, WHITE);
    b.box(0.55, 0.92, 0.08, 0.27, 2.1, 2.45, WHITE);
  } else b.box(0.2, 0.8, 0.08, 0.27, 2.1, 2.45, WHITE);
  b.box(0.03, 0.97, 0.45, 0.99, 2.1, 2.2, "#c9a58a"); // folded blanket
  b.decalY = 2.22;
};
const cot: Rule = (b) => {
  b.box(0, 1, 0, 1, 0, 0.8, WOOD);
  b.box(0.05, 0.95, 0.05, 0.95, 0.8, 1.2, "#f5e7ef");
  b.box(0, 0.05, 0, 1, 0, 3, WOOD);
  b.box(0.95, 1, 0, 1, 0, 3, WOOD);
};
const table: Rule = (b) => {
  if (b.round) {
    b.cyl(0.5, 0.5, 0.5, 0.5, 2.3, 2.5, WOOD);
    b.cyl(0.5, 0.5, 0.08, 0.08, 0, 2.3, DARK_WOOD);
  } else {
    b.box(0, 1, 0, 1, 2.3, 2.5, WOOD);
    b.legs(0.06, 2.3, DARK_WOOD);
  }
};
const lowTable: Rule = (b) => {
  b.box(0, 1, 0, 1, 1.3, 1.45, WOOD);
  b.legs(0.07, 1.3, DARK_WOOD);
};
const desk: Rule = (b) => {
  b.box(0, 1, 0, 1, 2.3, 2.5, WOOD);
  b.box(0, 0.25, 0, 1, 0, 2.3, DARK_WOOD); // drawers
  b.box(0.8, 1, 0.75, 1, 0, 2.3, DARK_WOOD); // far leg block
};
const diningSet: Rule = (b) => {
  b.box(0.2, 0.8, 0.2, 0.8, 2.3, 2.5, WOOD);
  b.legs(0.24, 2.3, DARK_WOOD);
  for (const [u, v] of [[0.5, 0.06], [0.5, 0.94], [0.06, 0.5], [0.94, 0.5], [0.3, 0.06], [0.7, 0.06], [0.3, 0.94], [0.7, 0.94]]) b.box(u - 0.05, u + 0.05, v - 0.05, v + 0.05, 0, 1.6, DARK_WOOD);
};
const chair: Rule = (b) => {
  b.box(0.08, 0.92, 0.08, 0.92, 1.4, 1.6, WOOD);
  b.box(0.08, 0.92, 0.04, 0.16, 1.6, 3.2, WOOD);
  b.legs(0.12, 1.4, DARK_WOOD, 0.05);
  b.decalY = 1.62;
};
const wardrobe: Rule = (b) => {
  b.box(0, 1, 0, 1, 0, 6.8, "#a47a52");
  b.box(0.02, 0.98, 0.94, 1, 0.2, 6.6, "#b88d63"); // door fronts
  b.box(0.48, 0.52, 0.9, 1, 3, 4.2, STEEL);
};
const shelf: Rule = (b) => {
  b.box(0, 1, 0, 1, 0, 6, "#a47a52");
  for (let i = 1; i < 6; i++) b.box(0.05, 0.95, 0.5, 1, i - 0.05, i + 0.05, "#d6b78f");
};
const tvUnit: Rule = (b) => {
  b.box(0, 1, 0, 1, 0, 1.7, "#4b5563");
  b.box(0.12, 0.88, 0.2, 0.3, 1.7, 3.9, "#0f172a"); // the screen
  b.decalY = 1.72;
};
const toilet: Rule = (b) => {
  b.box(0.2, 0.8, 0, 0.3, 0, 2.2, WHITE); // cistern
  b.cyl(0.5, 0.65, 0.34, 0.33, 0, 1.3, WHITE);
  b.cyl(0.5, 0.65, 0.28, 0.27, 1.3, 1.36, "#e2e8f0"); // seat
  b.decalY = 2.25;
};
const squat: Rule = (b) => {
  b.box(0.1, 0.9, 0.1, 0.9, 0, 0.15, WHITE);
  b.cyl(0.5, 0.5, 0.2, 0.28, 0.15, 0.2, "#475569");
};
const basin: Rule = (b) => {
  b.box(0, 1, 0, 1, 0, 2.7, "#d1d5db");
  b.box(0.05, 0.95, 0.05, 0.95, 2.7, 2.78, "#e5e7eb");
  b.cyl(0.5, 0.55, 0.3, 0.32, 2.6, 2.82, WHITE);
};
const pedestalBasin: Rule = (b) => {
  b.cyl(0.5, 0.5, 0.12, 0.12, 0, 2.6, WHITE);
  b.cyl(0.5, 0.55, 0.45, 0.42, 2.6, 3, WHITE);
};
const bathtub: Rule = (b) => {
  b.box(0, 1, 0, 1, 0, 1.8, WHITE);
  b.box(0.08, 0.92, 0.08, 0.92, 1.7, 1.86, "#bfe3f5");
};
const shower: Rule = (b) => {
  b.box(0, 1, 0, 1, 0, 0.18, "#cbd5e1");
  b.box(0, 0.03, 0, 1, 0, 7, "#cfe8f3");
  b.box(0.46, 0.54, 0.1, 0.18, 0.18, 7, STEEL); // shower column
  b.cyl(0.5, 0.25, 0.1, 0.1, 6.9, 7.1, STEEL);
};
const counter: Rule = (b) => {
  b.box(0, 1, 0, 1, 0, 2.9, "#c9b290");
  b.box(0, 1, 0, 1, 2.9, 3.05, "#3f3f46");
  b.box(0.05, 0.4, 0.2, 0.8, 3.05, 3.1, STEEL);
};
const kitchenSink: Rule = (b) => {
  b.box(0, 1, 0, 1, 0, 2.9, "#c9b290");
  b.box(0, 1, 0, 1, 2.9, 3.05, "#3f3f46");
  b.box(0.15, 0.6, 0.2, 0.8, 2.95, 3.1, STEEL);
  b.box(0.75, 0.8, 0.1, 0.2, 3.05, 3.7, STEEL); // tap
};
const stove: Rule = (b) => {
  b.box(0, 1, 0, 1, 0, 3, "#d1d5db");
  b.box(0.04, 0.96, 0.04, 0.96, 3, 3.08, "#111827");
  for (const [u, v] of [[0.28, 0.3], [0.72, 0.3], [0.28, 0.72], [0.72, 0.72]]) b.cyl(u, v, 0.14, 0.14, 3.08, 3.14, "#4b5563");
};
const fridge: Rule = (b) => {
  b.box(0, 1, 0, 1, 0, 5.8, "#d4d7dc");
  b.box(0.04, 0.96, 0.97, 1, 3.7, 3.75, "#9ca3af"); // door split
  b.box(0.85, 0.9, 0.94, 1, 3.9, 5, STEEL);
  b.box(0.85, 0.9, 0.94, 1, 1.5, 3.2, STEEL);
};
const washer: Rule = (b) => {
  b.box(0, 1, 0, 1, 0, 3, "#d9dce1");
  b.cyl(0.5, 0.58, 0.32, 0.32, 3, 3.06, "#1e293b"); // drum seen from the top
};
const hood: Rule = (b) => {
  b.box(0.05, 0.95, 0.05, 0.95, 5.9, 6.5, STEEL);
  b.box(0.35, 0.65, 0.35, 0.65, 6.5, 8.4, STEEL);
};
const geyser: Rule = (b) => b.cyl(0.5, 0.5, 0.5, 0.5, 6.2, 7.6, WHITE);
const tank: Rule = (b) => {
  if (b.round) {
    b.cyl(0.5, 0.5, 0.5, 0.5, 0, 4, "#2563eb");
    b.cyl(0.5, 0.5, 0.2, 0.2, 4, 4.15, "#1d4ed8");
  } else b.box(0, 1, 0, 1, 0, 4, "#2563eb");
};
const car: Rule = (b) => {
  const long = b.w >= b.d;
  b.box(0, 1, 0, 1, 0.5, 2.1, "#64748b");
  for (const [u, v] of long ? [[0.18, 0.04], [0.82, 0.04], [0.18, 0.96], [0.82, 0.96]] : [[0.04, 0.18], [0.04, 0.82], [0.96, 0.18], [0.96, 0.82]]) {
    const wu = long ? 0.1 : 0.05;
    const wv = long ? 0.05 : 0.1;
    b.box(u - wu, u + wu, v - wv, v + wv, 0, 0.9, "#111827"); // wheels
  }
  if (long) b.box(0.25, 0.75, 0.08, 0.92, 2.1, 3.6, "#bcd4e6");
  else b.box(0.08, 0.92, 0.25, 0.75, 2.1, 3.6, "#bcd4e6");
};
const bike: Rule = (b) => {
  const long = b.w >= b.d;
  const [u0, u1, v0, v1] = long ? [0, 1, 0.38, 0.62] : [0.38, 0.62, 0, 1];
  b.box(u0, u1, v0, v1, 0.6, 1.8, "#374151");
  if (long) {
    b.box(0, 0.16, 0.45, 0.55, 0, 1.9, "#111827"); // wheels
    b.box(0.84, 1, 0.45, 0.55, 0, 1.9, "#111827");
  } else {
    b.box(0.45, 0.55, 0, 0.16, 0, 1.9, "#111827");
    b.box(0.45, 0.55, 0.84, 1, 0, 1.9, "#111827");
  }
  if (long) b.box(0.3, 0.6, 0.3, 0.7, 1.8, 2.3, "#111827");
  else b.box(0.3, 0.7, 0.3, 0.6, 1.8, 2.3, "#111827");
  if (long) b.box(0.05, 0.12, 0.2, 0.8, 1.8, 3, "#374151");
  else b.box(0.2, 0.8, 0.05, 0.12, 1.8, 3, "#374151");
};
const planter: Rule = (b) => {
  b.box(0, 1, 0, 1, 0, 1.3, "#8a4b2a");
  b.box(0.06, 0.94, 0.06, 0.94, 1.3, 2.3, GREEN);
};
const tree: Rule = (b) => {
  const big = Math.max(b.w, b.d);
  const top = Math.max(5, Math.min(11, big * 1.5));
  b.cyl(0.5, 0.5, 0.07, 0.07, 0, top * 0.45 + 0.3, "#6b4a2b", 10); // the trunk always reaches the canopy
  b.cyl(0.5, 0.5, 0.5, 0.5, top * 0.45, top * 0.75, GREEN, 14);
  b.cyl(0.5, 0.5, 0.33, 0.33, top * 0.75, top, "#357a43", 14);
};
const pot: Rule = (b) => {
  b.cyl(0.5, 0.5, 0.3, 0.3, 0, 1.1, "#8a4b2a", 12);
  b.cyl(0.5, 0.5, 0.45, 0.45, 1.1, 2.4, GREEN, 12);
};
const column: Rule = (b) => b.box(0, 1, 0, 1, 0, b.wallH, "#d9d3c5");
const rug: Rule = (b) => b.box(0, 1, 0, 1, 0, 0.06, "#b9482f");
const block = (h: number, color: string, y0 = 0): Rule => (b) => b.box(0, 1, 0, 1, y0, y0 + h, color);
const wallCab: Rule = (b) => b.box(0, 1, 0, 1, 4.8, 7, "#cdb89a");
const solar: Rule = (b) => {
  b.box(0, 1, 0, 1, 3, 3.3, "#1e3a5f");
  b.legs(0.1, 3, STEEL, 0.03);
};
const mandir: Rule = (b) => {
  b.box(0, 1, 0, 1, 0, 2.4, "#c08a4c");
  b.box(0.1, 0.9, 0.1, 0.9, 2.4, 4.8, "#d4a05a");
  b.box(0.3, 0.7, 0.3, 0.7, 4.8, 6, "#e8b866");
};

/** First match wins. */
const SHAPES: Array<[RegExp, Rule]> = [
  [/^stair|^stairs/, () => undefined], // handled separately
  [/^tree|^shrub/, tree],
  [/planter|large-planter|rangoli|balcony-planters|plant-floor$/, planter],
  [/plant-small|^plant|floor-vase|tulsi|vrindavan|table-arrangement/, pot],
  [/^post$|^column$/, column],
  [/^rug|yoga-mat|wall-art|picture/, rug],
  [/bed-crib|baby-cot/, cot],
  [/^bed|bunk|floor-mattress|^loft/, bed],
  [/^armchair|recliner|bean-bag|swing-chair|wicker-chair|lounge-chair|ottoman/, armchair],
  [/sofa|loveseat|diwan|chowki|wicker-loveseat|outdoor-sofa/, sofa],
  [/dining-set|dining-4|dining-6|dining-8|dining-table|umbrella-table/, diningSet],
  [/^dining-chair|^chair|^stool|office-chair|chair$/, chair],
  [/coffee-table|side-table|sofa-table|nightstand|table-picture|wicker-table/, lowTable],
  [/study|desk|^wfh|standing|office-set|workbench|kitchen-desk/, desk],
  [/table|console|bar-unit|breakfast|foyer-console|buffet|crockery|hutch|dresser|dressing|chest|shoe/, table],
  [/^tv-unit|^tv-stand|^tv-wall|large-tv/, tvUnit],
  [/wardrobe|walk-in|^tall|pantry|^dress$/, wardrobe],
  [/bookshelf|storage-shelves|filing|bookcase|shoe-rack/, shelf],
  [/toilet|^wc$|wall-hung-wc/, toilet],
  [/squat/, squat],
  [/washbasin-pedestal/, pedestalBasin],
  [/basin|vanity/, basin],
  [/bathtub|freestanding-tub|whirlpool|swim-spa|plunge-pool/, bathtub],
  [/shower/, shower],
  [/kitchen-sink|island-sink|^sink|utility-sink/, kitchenSink],
  [/^range$|^stove|induction|hob|cooktop|built-in-oven/, stove],
  [/base-cab|kitchen-counter|counter|island|drawer-base|corner-base|sink-base/, counter],
  [/wall-cab|ceiling-cab|corner-wall-cab/, wallCab],
  [/range-hood|^chimney/, hood],
  [/refrigerator|^fridge/, fridge],
  [/washer|washing|dryer|dishwasher|microwave/, washer],
  [/geyser|water-heater/, geyser],
  [/water-tank|rainwater-tank|gas-tank|oil-tank|gas-cylinder/, tank],
  [/^suv$|^car$/, car],
  [/motorcycle|scooter|bicycle/, bike],
  [/solar-panel/, solar],
  [/mandir|pooja|jhula/, mandir],
  [/ac-outdoor/, block(2.3, "#e5e7eb")],
  [/ac-unit/, block(1.2, "#f4f4f2", 6.5)],
];

const WIRING: Partial<Record<PointKind, { y0: number; h: number; c: string; max?: number }>> = {
  "wall-light": { y0: 6.3, h: 0.5, c: "#fde68a", max: 0.8 },
  switchboard: { y0: 3.8, h: 0.7, c: "#f8fafc", max: 0.6 },
  "socket-6a": { y0: 1.3, h: 0.4, c: "#f8fafc", max: 0.5 },
  "socket-16a": { y0: 1.3, h: 0.5, c: "#e2e8f0", max: 0.5 },
  ac: { y0: 7, h: 1.1, c: WHITE, max: 3.2 },
  geyser: { y0: 6.2, h: 1.4, c: WHITE, max: 1.4 },
  tv: { y0: 3.2, h: 1.8, c: "#111827", max: 4 },
  db: { y0: 4.4, h: 1.5, c: "#cbd5e1", max: 1.2 },
  bell: { y0: 5.4, h: 0.4, c: "#fef3c7", max: 0.5 },
  induction: { y0: 3, h: 0.1, c: "#111827", max: 1.6 },
  chimney: { y0: 6, h: 1.9, c: STEEL, max: 2.5 },
  washing: { y0: 0, h: 3, c: "#d1d5db", max: 2.4 },
  fridge: { y0: 0, h: 5.8, c: "#d4d7dc", max: 2.8 },
  ev: { y0: 3.5, h: 1.2, c: "#16a34a", max: 1.2 },
  inverter: { y0: 0, h: 2, c: "#334155", max: 1.6 },
  pump: { y0: 0, h: 1.4, c: "#475569", max: 1.4 },
  data: { y0: 1.3, h: 0.4, c: "#bfdbfe", max: 0.5 },
  cctv: { y0: 7, h: 0.5, c: "#111827", max: 0.7 },
  exhaust: { y0: 7, h: 0.9, c: "#e5e7eb", max: 1.1 },
};

function plate(soup: Soup, b: Builder, y0: number, y1: number, color: string, max?: number) {
  const m = max ?? Infinity;
  const hw = Math.min(b.w, m) / 2;
  const hd = Math.min(b.d, m) / 2;
  const c = b.pt(0.5, 0.5);
  const q = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, z]) => {
    const r = rotatePoint({ x: c.x + x, y: c.y + z }, c, b.p.rotation);
    return r;
  });
  soup.add("object", color, prism(q, b.y + y0, b.y + y1));
}

export function buildObjects(soup: Soup, floor: FloorPlan, y: number, wallH: number, layers: Pick<Layers, "furniture" | "wiring">, decals: Decal[] = [], flat = false): number {
  let n = 0;
  // Ceiling fixtures only make sense under a ceiling: not in an open balcony or terrace, and not out in the yard.
  const covered = floor.rooms.filter((r) => r.type !== "balcony" && r.type !== "terrace");
  const hasCeiling = (p: FurniturePiece) => covered.some((r) => pointInRoom(r, { x: p.x + p.width / 2, y: p.y + p.height / 2 }));
  for (const p of floor.furniture) {
    if (p.width < 1 || p.height < 1) continue;
    const b = new Builder(soup, p, y, wallH);
    const kind = pointKindOf(p.catalogId);
    if (p.catalogId.startsWith("el-") || kind) {
      if (!layers.wiring) continue;
      n++;
      if ((kind === "light" || kind === "fan") && !hasCeiling(p)) continue;
      if (flat && kind) {
        overlayMark(soup, b, kind);
        continue;
      }
      if (kind === "light") b.cyl(0.5, 0.5, Math.min(0.5, 0.45 / Math.max(b.w, 0.1)), Math.min(0.5, 0.45 / Math.max(b.d, 0.1)), wallH - 0.14, wallH, "#fff3b0", 14);
      else if (kind === "fan") fan(soup, b, wallH);
      else if (kind) {
        const spec = WIRING[kind];
        if (spec) plate(soup, b, spec.y0, spec.y0 + spec.h, spec.c, spec.max);
      }
      continue;
    }
    if (!layers.furniture) continue;
    n++;
    const id = p.catalogId;
    if (flat && /^ceiling-fan$|^light-/.test(id)) {
      if (hasCeiling(p)) overlayMark(soup, b, /fan/.test(id) ? "fan" : "light");
      else n--;
    } else if (flat && WALL_MOUNTED.test(id)) {
      // Hung on a wall, so with the wall lowered it is shown as a flat footprint on the floor, not left floating.
      overlayPlate(soup, b, "#94a3b8");
    } else if (/^stair|^stairs/.test(id)) steps(soup, b, wallH);
    else if (/^ceiling-fan$|^light-/.test(id) && !hasCeiling(p)) n--;
    else if (/^ceiling-fan$/.test(id)) fan(soup, b, wallH);
    else if (/^light-/.test(id)) plate(soup, b, wallH - 0.15, wallH, "#fff7cc", 1);
    else {
      (SHAPES.find(([re]) => re.test(id))?.[1] ?? block(2.5, "#9aa3ad"))(b);
      const src = symbolSrcFor(id);
      if (src && b.top > 0) decals.push({ src, corners: [b.pt(0, 0), b.pt(1, 0), b.pt(1, 1), b.pt(0, 1)], y: y + (b.decalY ?? b.top) + 0.03 });
    }
  }
  return n;
}

/** A hub and two crossed blades under the ceiling. */
function fan(soup: Soup, b: Builder, ceiling: number) {
  const bld = new Builder(soup, { ...b.p, width: 3.8 * PX_PER_FT, height: 3.8 * PX_PER_FT, x: b.cx - 1.9 * PX_PER_FT, y: b.cy - 1.9 * PX_PER_FT, rotation: 0 }, b.y, b.wallH);
  bld.box(0.02, 0.98, 0.45, 0.55, ceiling - 0.9, ceiling - 0.85, "#6b7280");
  bld.box(0.45, 0.55, 0.02, 0.98, ceiling - 0.9, ceiling - 0.85, "#6b7280");
  bld.cyl(0.5, 0.5, 0.1, 0.1, ceiling - 1, ceiling - 0.75, "#374151", 10);
  bld.box(0.49, 0.51, 0.49, 0.51, ceiling - 0.75, ceiling, "#374151");
}

/** A flight of steps one floor high, rising towards the symbol's top edge, where its arrow points. */
function steps(soup: Soup, b: Builder, wallH: number) {
  const count = 16;
  const rise = (wallH + 0.5) / count;
  for (let i = 0; i < count; i++) {
    b.box(0, 1, (count - i - 1) / count, (count - i) / count, 0, rise * (i + 1), i % 2 ? "#cfc8ba" : "#bfb8aa");
  }
}

const WIRE = "#dc2626";
const WIRE_T = 0.07;

/** A thin square-section run between two plan points at one height, or a vertical riser when the points coincide. */
function run(soup: Soup, a: Pt, b: Pt, y0: number, y1: number, role: "object" | "overlay" = "object") {
  const dx = b.x - a.x;
  const dz = b.y - a.y;
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) {
    const h = WIRE_T / 2;
    soup.add(role, WIRE, prism([{ x: a.x - h, y: a.y - h }, { x: a.x + h, y: a.y - h }, { x: a.x + h, y: a.y + h }, { x: a.x - h, y: a.y + h }], y0, y1));
    return;
  }
  const nx = (-dz / len) * (WIRE_T / 2);
  const nz = (dx / len) * (WIRE_T / 2);
  soup.add(role, WIRE, prism([{ x: a.x + nx, y: a.y + nz }, { x: b.x + nx, y: b.y + nz }, { x: b.x - nx, y: b.y - nz }, { x: a.x - nx, y: a.y - nz }], y0, y1));
}

/**
 * The control wiring, as an electrician would run it: from each switch board up the wall to the ceiling, along the ceiling
 * (bending the same way the 2D dotted line does) to the light, fan or exhaust it switches. Returns how many runs were drawn.
 */
export function buildWiring(soup: Soup, floor: FloorPlan, y: number, wallH: number, flat = false): number {
  const lines = controlLines(floor);
  const ceiling = y + wallH - 0.3;
  for (const l of lines) {
    const [x1, y1, bx, by, x2, y2] = l.points;
    const a = { x: ft(x1), y: ft(y1) };
    const m = { x: ft(bx), y: ft(by) };
    const c = { x: ft(x2), y: ft(y2) };
    if (flat) {
      // On the floor as an overlay, so it never floats over lowered walls.
      run(soup, a, m, y + 0.1, y + 0.14, "overlay");
      run(soup, m, c, y + 0.1, y + 0.14, "overlay");
      continue;
    }
    run(soup, a, a, y + Math.min(4.3, wallH - 0.8), ceiling + WIRE_T);
    run(soup, a, m, ceiling, ceiling + WIRE_T);
    run(soup, m, c, ceiling, ceiling + WIRE_T);
  }
  return lines.length;
}

/** Symbols hung on a wall, so they are meant to be off the floor. */
export const WALL_MOUNTED = /wall-cab|ceiling-cab|corner-wall-cab|range-hood|^chimney|geyser|water-heater|^ac-unit|wall-art|picture|mirror/;

/** The blocks a symbol is built from, in symbol space, for checking that each one rests on the floor or on another block. */
export function shapeParts(catalogId: string, widthFt = 4, depthFt = 4): Builder["parts"] {
  const p: FurniturePiece = { id: "t", catalogId, name: catalogId, x: 0, y: 0, width: widthFt * PX_PER_FT, height: depthFt * PX_PER_FT, rotation: 0 };
  const b = new Builder(new Soup(), p, 0, 10);
  (SHAPES.find(([re]) => re.test(catalogId))?.[1] ?? block(2.5, "#9aa3ad"))(b);
  return b.parts;
}

const MARK: Partial<Record<PointKind, string>> = {
  light: "#facc15",
  fan: "#475569",
  "wall-light": "#fbbf24",
  exhaust: "#64748b",
  switchboard: "#2563eb",
  "socket-6a": "#16a34a",
  "socket-16a": "#15803d",
  ac: "#06b6d4",
  geyser: "#f97316",
  tv: "#7c3aed",
  db: "#dc2626",
  data: "#0891b2",
  induction: "#334155",
  chimney: "#64748b",
  washing: "#0ea5e9",
  fridge: "#0ea5e9",
  ev: "#22c55e",
  inverter: "#a855f7",
  pump: "#0369a1",
  cctv: "#111827",
  bell: "#f59e0b",
};

/** A flat, always-visible marker on the floor for a wiring point, used when the walls are lowered so nothing hangs in the air. */
function overlayMark(soup: Soup, b: Builder, kind: PointKind) {
  const color = MARK[kind] ?? "#475569";
  const y0 = b.y + 0.05;
  if (kind === "light" || kind === "wall-light" || kind === "exhaust") {
    const r = kind === "light" ? 0.5 : 0.35;
    const c = b.pt(0.5, 0.5);
    const ring = Array.from({ length: 14 }, (_, i) => ({ x: c.x + r * Math.cos((i / 14) * 2 * Math.PI), y: c.y + r * Math.sin((i / 14) * 2 * Math.PI) }));
    const out: number[] = [];
    for (let i = 0; i < 14; i++) {
      const j = (i + 1) % 14;
      out.push(...tri([c.x, y0 + 0.04, c.y], [ring[i].x, y0 + 0.04, ring[i].y], [ring[j].x, y0 + 0.04, ring[j].y]));
    }
    soup.add("overlay", color, out);
    return;
  }
  if (kind === "fan") {
    const c = b.pt(0.5, 0.5);
    const arm = 1.4;
    const t = 0.15;
    soup.add("overlay", color, prism([{ x: c.x - arm, y: c.y - t }, { x: c.x + arm, y: c.y - t }, { x: c.x + arm, y: c.y + t }, { x: c.x - arm, y: c.y + t }], y0, y0 + 0.04));
    soup.add("overlay", color, prism([{ x: c.x - t, y: c.y - arm }, { x: c.x + t, y: c.y - arm }, { x: c.x + t, y: c.y + arm }, { x: c.x - t, y: c.y + arm }], y0, y0 + 0.04));
    return;
  }
  overlayPlate(soup, b, color, 0.8);
}

function overlayPlate(soup: Soup, b: Builder, color: string, max = Infinity) {
  const c = b.pt(0.5, 0.5);
  const hw = Math.min(b.w, max) / 2;
  const hd = Math.min(b.d, max) / 2;
  const q = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, z]) => rotatePoint({ x: c.x + x, y: c.y + z }, c, b.p.rotation));
  soup.add("overlay", color, prism(q, b.y + 0.05, b.y + 0.09));
}
