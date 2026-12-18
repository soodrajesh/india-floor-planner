import { PX_PER_FT } from "@/lib/constants";
import { pointInRoom } from "@/lib/electrical/inventory";
import { dominantAngle } from "@/lib/model3d/footprint";
import { rotatePoint } from "@/lib/geometry/transform";
import type { Project, Room } from "@/lib/types";

/**
 * An indicative RCC frame for a plan: a column at every room corner and wall junction (plus extra ones where a span runs
 * long), and a beam along every wall line between columns. Sizes come from common Indian thumb rules by number of storeys
 * and span. This is a planning aid for talking to your structural engineer, never a design.
 */

export const MM_PER_FT = 304.8;
/** Longest beam span before an intermediate column is added, in feet (about 4.3 m). */
export const MAX_SPAN_FT = 14;
/** Beam width: 230 mm (9 in), the wall width, and above the 200 mm minimum for residential beams. */
export const BEAM_WIDTH_MM = 230;
export const SLAB_MM = 125;

const MERGE_FT = 1;
const ON_EDGE_FT = 0.9;
/** Balconies and open terraces are cantilevered or open, so they get no frame of their own. */
const NO_FRAME: Room["type"][] = ["balcony", "terrace"];

export interface Pt {
  x: number;
  y: number;
}

export interface Column {
  floor: number;
  /** Plan position in feet. */
  x: number;
  y: number;
  /** Section in mm. */
  wMM: number;
  dMM: number;
  /** True when the column stands outside the rooms of its floor, because a floor above overhangs. */
  overhang: boolean;
}

export interface Beam {
  floor: number;
  a: Pt;
  b: Pt;
  spanFt: number;
  widthMM: number;
  depthMM: number;
}

export interface Structure {
  columns: Column[];
  beams: Beam[];
  /** Degrees: the direction the frame is laid out in, from the plan's main walls. */
  angle: number;
  warnings: string[];
  floors: string[];
}

/** Typical column section by the number of storeys it carries (including its own). */
export function columnSection(storeys: number): { wMM: number; dMM: number } {
  if (storeys <= 1) return { wMM: 230, dMM: 230 };
  if (storeys === 2) return { wMM: 230, dMM: 300 };
  if (storeys === 3) return { wMM: 300, dMM: 300 };
  if (storeys === 4) return { wMM: 300, dMM: 380 };
  return { wMM: 300, dMM: 450 };
}

/** Beam depth: about span/12, rounded up to 50 mm, never under 300 mm (380 mm in a three-storey or taller house), capped at 600 mm. */
export function beamDepth(spanFt: number, totalStoreys: number): number {
  const min = totalStoreys >= 3 ? 380 : 300;
  const raw = (spanFt * MM_PER_FT) / 12;
  return Math.min(600, Math.max(min, Math.ceil(raw / 50) * 50));
}

const label = (mm: number) => `${Math.round(mm / 25.4)}`;
export const sectionLabel = (wMM: number, dMM: number) => `${wMM} × ${dMM} mm (${label(wMM)} × ${label(dMM)} in)`;

function corners(room: Room): Pt[] {
  const c = { x: room.x + room.width / 2, y: room.y + room.height / 2 };
  return [
    { x: room.x, y: room.y },
    { x: room.x + room.width, y: room.y },
    { x: room.x + room.width, y: room.y + room.height },
    { x: room.x, y: room.y + room.height },
  ].map((p) => {
    const r = rotatePoint(p, c, room.rotation);
    return { x: r.x / PX_PER_FT, y: r.y / PX_PER_FT };
  });
}

/** Where a point falls along a segment: distance across it, and how far along (0 to length). */
function along(p: Pt, a: Pt, b: Pt): { across: number; t: number; len: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1e-9;
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len;
  const across = Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / len;
  return { across, t, len };
}

/** Greedy clustering: points closer than MERGE_FT become one, at their average. */
function cluster(points: Pt[]): Pt[] {
  const groups: Array<{ sx: number; sy: number; n: number }> = [];
  for (const p of points) {
    const g = groups.find((q) => Math.hypot(q.sx / q.n - p.x, q.sy / q.n - p.y) <= MERGE_FT);
    if (g) {
      g.sx += p.x;
      g.sy += p.y;
      g.n++;
    } else groups.push({ sx: p.x, sy: p.y, n: 1 });
  }
  return groups.map((g) => ({ x: g.sx / g.n, y: g.sy / g.n }));
}

const ft = (px: number) => px / PX_PER_FT;
const px = (p: Pt): Pt => ({ x: p.x * PX_PER_FT, y: p.y * PX_PER_FT });

function framed(rooms: Room[]): Room[] {
  return rooms.filter((r) => !NO_FRAME.includes(r.type));
}

function edgesOf(rooms: Room[]): Array<[Pt, Pt]> {
  const out: Array<[Pt, Pt]> = [];
  for (const room of rooms) {
    const c = corners(room);
    for (let i = 0; i < 4; i++) out.push([c[i], c[(i + 1) % 4]]);
  }
  return out;
}

/** How many of sixteen points 0.8 ft around p lie in open air: 0 inside, about 8 on a straight outside wall, about 12 at a convex corner, about 4 at a concave one. */
function openSamples(p: Pt, own: Room[]): number {
  let n = 0;
  for (let k = 0; k < 16; k++) {
    const a = ((k + 0.5) / 16) * 2 * Math.PI;
    const q = px({ x: p.x + 0.8 * Math.cos(a), y: p.y + 0.8 * Math.sin(a) });
    if (!own.some((r) => pointInRoom(r, q))) n++;
  }
  return n;
}

/**
 * One floor's frame. Columns are mandatory at the corners of the outline and under any column from a floor above, plus the
 * corners of rooms longer than the span limit. Where an outside wall runs straight, a partition junction becomes a column
 * only as often as needed to keep spans within the limit, so columns line up with partitions where they can. Interior
 * partition corners get none, because a partition rests on the slab. Beams run between neighbouring columns along room
 * walls, including walls of the floors above, which need something under them.
 */
/** Collinear edges that touch or overlap become one run, so a wall made of several rooms' edges is treated as one line. */
function runsOf(edges: Array<[Pt, Pt]>): Array<[Pt, Pt]> {
  const groups = new Map<string, Array<{ s: number; e: number; o: Pt; d: Pt }>>();
  for (const [a, b] of edges) {
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1e-6) continue;
    let d = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
    let o = a;
    let [s0, e0] = [0, len];
    if (d.x < -1e-9 || (Math.abs(d.x) <= 1e-9 && d.y < 0)) {
      d = { x: -d.x, y: -d.y };
      o = b;
    }
    const ang = Math.round((Math.atan2(d.y, d.x) * 180) / Math.PI / 0.5);
    const off = Math.round((o.x * d.y - o.y * d.x) / 0.5);
    const key = `${ang}|${off}`;
    const list = groups.get(key) ?? [];
    list.push({ s: s0, e: e0, o, d });
    groups.set(key, list);
    [s0, e0] = [s0, e0];
  }
  const out: Array<[Pt, Pt]> = [];
  for (const list of groups.values()) {
    const { o, d } = list[0];
    const iv = list
      .map((q) => {
        const t0 = (q.o.x - o.x) * d.x + (q.o.y - o.y) * d.y;
        return [t0, t0 + (q.e - q.s)] as [number, number];
      })
      .sort((u, v) => u[0] - v[0]);
    let [cs, ce] = iv[0];
    const push = (x: number, y: number) => out.push([{ x: o.x + d.x * x, y: o.y + d.y * x }, { x: o.x + d.x * y, y: o.y + d.y * y }]);
    for (const [x, y] of iv.slice(1)) {
      if (x <= ce + 0.5) ce = Math.max(ce, y);
      else {
        push(cs, ce);
        [cs, ce] = [x, y];
      }
    }
    push(cs, ce);
  }
  return out;
}

function frameOf(own: Room[], scope: Room[], carried: Pt[]): { points: Pt[]; beams: Array<[Pt, Pt]> } {
  const edges = edgesOf(scope);
  const runs = runsOf(edges);
  const raw = [...edges.flatMap(([a, b]) => [a, b]), ...carried];
  const near = (p: Pt, list: Pt[]) => list.some((q) => Math.hypot(p.x - q.x, p.y - q.y) <= MERGE_FT);
  // Classify before clustering, so a short jog in a wall cannot hide a corner.
  const mustRaw: Pt[] = [];
  const optRaw: Pt[] = [];
  for (const p of raw) {
    if (near(p, carried)) {
      mustRaw.push(p);
      continue;
    }
    const open = openSamples(p, own);
    if (open === 0) continue;
    if (open >= 7 && open <= 9) optRaw.push(p);
    else mustRaw.push(p);
  }
  for (const room of scope) {
    if (ft(room.width) <= MAX_SPAN_FT && ft(room.height) <= MAX_SPAN_FT) continue;
    mustRaw.push(...corners(room));
  }
  const selected = new Set<Pt>(cluster(mustRaw));
  const optional = new Set<Pt>(cluster(optRaw).filter((p) => !near(p, [...selected])));
  const onEdge = (a: Pt, b: Pt, pts: Pt[]) =>
    pts
      .map((p) => ({ p, ...along(p, a, b) }))
      .filter((q) => q.across <= ON_EDGE_FT && q.t >= -ON_EDGE_FT && q.t <= q.len + ON_EDGE_FT)
      .sort((u, v) => u.t - v.t);
  const extra: Pt[] = [];
  // Selecting a point on one wall can complete a pair on another, so repeat until nothing changes.
  for (let pass = 0; pass < 4; pass++) {
    const before = selected.size;
    for (const [a, b] of runs) {
      const on = onEdge(a, b, [...selected, ...optional]);
      // Between each pair of columns already chosen, pick optional junctions as far apart as the limit allows.
      let last = -1;
      for (let i = 0; i < on.length; i++) {
        if (!selected.has(on[i].p)) continue;
        if (last >= 0) {
          let from = last;
          while (on[i].t - on[from].t > MAX_SPAN_FT) {
            let pick = -1;
            for (let k = from + 1; k < i; k++) if (!selected.has(on[k].p) && on[k].t - on[from].t <= MAX_SPAN_FT && on[k].t - on[from].t > 1) pick = k;
            if (pick < 0) {
              // No junction to use: equal spacing, never longer than the limit.
              const gap = on[i].t - on[from].t;
              const n = Math.ceil(gap / MAX_SPAN_FT) - 1;
              for (let m = 1; m <= n; m++) {
                const f = m / (n + 1);
                extra.push({ x: on[from].p.x + (on[i].p.x - on[from].p.x) * f, y: on[from].p.y + (on[i].p.y - on[from].p.y) * f });
              }
              break;
            }
            selected.add(on[pick].p);
            from = pick;
          }
        }
        last = i;
      }
    }
    if (selected.size === before) break;
  }
  let points = cluster([...selected, ...extra]);
  const build = (): Array<[Pt, Pt]> => {
    const seen = new Set<string>();
    const beams: Array<[Pt, Pt]> = [];
    const key = (p: Pt) => `${Math.round(p.x * 2)},${Math.round(p.y * 2)}`;
    for (const [a, b] of runs) {
      const on = onEdge(a, b, points);
      for (let i = 0; i + 1 < on.length; i++) {
        const [p, q] = [on[i].p, on[i + 1].p];
        if (Math.hypot(p.x - q.x, p.y - q.y) < 1) continue;
        const k = [key(p), key(q)].sort().join("|");
        if (seen.has(k)) continue;
        seen.add(k);
        beams.push([p, q]);
      }
    }
    return beams;
  };
  let beams = build();
  // A long beam between two columns that no wall junction could split gets an extra column at equal spacing.
  for (let pass = 0; pass < 3; pass++) {
    const long = beams.filter(([p, q]) => Math.hypot(p.x - q.x, p.y - q.y) > MAX_SPAN_FT + 0.05);
    if (!long.length) break;
    for (const [p, q] of long) {
      const n = Math.ceil(Math.hypot(p.x - q.x, p.y - q.y) / MAX_SPAN_FT) - 1;
      for (let m = 1; m <= n; m++) extra.push({ x: p.x + ((q.x - p.x) * m) / (n + 1), y: p.y + ((q.y - p.y) * m) / (n + 1) });
    }
    points = cluster([...selected, ...extra]);
    beams = build();
  }
  return { points, beams };
}

export function structureLayout(project: Pick<Project, "floors">): Structure {
  const floors = [...project.floors].sort((a, b) => a.level - b.level);
  const all = floors.flatMap((f) => framed(f.rooms));
  const warnings: string[] = [];
  const columns: Column[] = [];
  const beams: Beam[] = [];
  const total = floors.length;
  // Top floor first, so columns that carry a floor above can be carried down.
  let carried: Pt[] = [];
  for (let i = total - 1; i >= 0; i--) {
    const own = framed(floors[i].rooms);
    const scope = floors.slice(i).flatMap((f) => framed(f.rooms));
    const { points, beams: runs } = frameOf(own, scope, carried);
    carried = points;
    const sec = columnSection(total - i);
    for (const p of points) {
      columns.push({ floor: i, x: p.x, y: p.y, ...sec, overhang: !own.some((r) => pointInRoom(r, px(p), 1.5 * PX_PER_FT)) });
    }
    for (const [a, b] of runs) {
      const spanFt = Math.hypot(a.x - b.x, a.y - b.y);
      beams.push({ floor: i, a, b, spanFt, widthMM: BEAM_WIDTH_MM, depthMM: beamDepth(spanFt, total) });
    }
    const out = columns.filter((c) => c.floor === i && c.overhang).length;
    if (out) warnings.push(`${floors[i].name}: ${out} column${out === 1 ? " stands" : "s stand"} outside the rooms because a floor above overhangs. Check with your engineer (cantilever or transfer beam).`);
    const long = runs.filter(([a, b]) => Math.hypot(a.x - b.x, a.y - b.y) > MAX_SPAN_FT + 0.5).length;
    if (long) warnings.push(`${floors[i].name}: ${long} beam span${long === 1 ? "" : "s"} over ${MAX_SPAN_FT} ft. Add a column or ask your engineer.`);
  }
  if (total >= 5) warnings.push("Five or more storeys need a full structural design; these sizes are only a starting point.");
  return { columns, beams, angle: dominantAngle(all), warnings: warnings.reverse(), floors: floors.map((f) => f.name) };
}

export interface BeamGroup {
  floor: number;
  widthMM: number;
  depthMM: number;
  count: number;
  totalFt: number;
}

export function beamGroups(s: Structure): BeamGroup[] {
  const map = new Map<string, BeamGroup>();
  for (const b of s.beams) {
    const k = `${b.floor}|${b.widthMM}|${b.depthMM}`;
    const g = map.get(k) ?? { floor: b.floor, widthMM: b.widthMM, depthMM: b.depthMM, count: 0, totalFt: 0 };
    g.count++;
    g.totalFt += b.spanFt;
    map.set(k, g);
  }
  return [...map.values()].sort((a, b) => a.floor - b.floor || a.depthMM - b.depthMM);
}

export const STRUCTURE_DISCLAIMER =
  "Indicative only, from common Indian thumb rules (column 230×230 mm for one storey, 230×300 for G+1, 300×300 for G+2, 300×380 for G+3; beams 230 mm wide, depth about span/12). Real sizes depend on loads, soil, seismic zone (IS 1893, IS 13920) and design to IS 456. Your structural engineer must design and approve the frame.";
