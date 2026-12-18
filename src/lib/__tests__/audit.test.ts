import { describe, expect, it } from "vitest";
import { PX_PER_FT } from "@/lib/constants";
import { pointKindOf, type PointKind } from "@/lib/electrical/points";
import { floorPoints } from "@/lib/electrical/inventory";
import { suggestPoints, wiringReport } from "@/lib/electrical/wiring";
import { buildModel, type WallMode } from "@/lib/model3d/buildModel";
import { applyDetection, detectSpaces } from "@/lib/plans/spaces";
import { applyTemplateToProject, createDefaultProject, INDIAN_TEMPLATES } from "@/lib/plans/templates";
import { MAX_SPAN_FT, structureLayout } from "@/lib/structure/layout";
import type { Project } from "@/lib/types";

const wired = (p: Project): Project => {
  const have = new Set<PointKind>();
  return {
    ...p,
    floors: p.floors.map((f) => {
      const add = suggestPoints(f, have);
      for (const a of add) { const k = pointKindOf(a.catalogId); if (k) have.add(k); }
      return { ...f, furniture: [...f.furniture, ...add] };
    }),
  };
};

describe("end-to-end audit over every template", () => {
  const rows: string[] = [];
  it.each(INDIAN_TEMPLATES.map((t) => [t.name, t.id]))("%s", (name, id) => {
    const base = applyTemplateToProject(createDefaultProject(), id);
    const p = wired(base);
    // 1. 3D builds in every combination without a bad vertex.
    for (const walls of ["full", "cutaway", "plan"] as WallMode[])
      for (const style of ["flat", "pitched"] as const)
        for (const on of [true, false]) {
          const m = buildModel({ ...p, roof: { ...p.roof, style } }, { walls, structure: on, furniture: on, wiring: on, roof: on });
          expect(m.surfaces.length, `${name} ${walls} ${style}`).toBeGreaterThan(0);
          for (const s of m.surfaces) {
            expect(s.positions.length % 9).toBe(0);
            for (const v of s.positions) if (!Number.isFinite(v)) throw new Error(`${name} ${walls}: non-finite vertex in ${s.role}`);
          }
          for (const d of m.decals) for (const c of d.corners) expect(Number.isFinite(c.x + c.y + d.y)).toBe(true);
        }
    // 2. every placed symbol is drawn (except ceiling items in open areas).
    const full = buildModel(p, { furniture: true, wiring: true });
    const placed = p.floors.reduce((n, f) => n + f.furniture.length, 0);
    expect(full.info.objects, `${name}: symbols drawn vs placed`).toBeGreaterThan(placed * 0.9);
    // 3. structure: columns carry down, beams join columns, spans in limit.
    const s = structureLayout(p);
    const near = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y) < 1.2;
    let orphanBeamEnds = 0;
    let loneColumns = 0;
    for (const b of s.beams) {
      const cols = s.columns.filter((c) => c.floor === b.floor);
      if (!cols.some((c) => near(c, b.a)) || !cols.some((c) => near(c, b.b))) orphanBeamEnds++;
      expect(b.spanFt).toBeLessThanOrEqual(MAX_SPAN_FT + 0.6);
    }
    for (const c of s.columns) if (!s.beams.some((b) => b.floor === c.floor && (near(c, b.a) || near(c, b.b)))) loneColumns++;
    const floating = s.columns.filter((c) => c.overhang).length;
    // 4. wiring and detection on the same plan.
    const rep = p.floors.map((f) => wiringReport(f, true));
    const short = rep.reduce((n, r) => n + r.rows.reduce((m, row) => m + row.missing.reduce((k, x) => k + x.short, 0), 0), 0);
    const spaces = p.floors.reduce((n, f) => n + detectSpaces(f).length, 0);
    rows.push(`${name.padEnd(28)} floors=${p.floors.length} cols=${String(s.columns.length).padStart(3)} beams=${String(s.beams.length).padStart(3)} orphanEnds=${orphanBeamEnds} lone=${loneColumns} overhang=${floating} wiringShort=${short} newRooms=${spaces} points=${p.floors.reduce((n, f) => n + floorPoints(f).length, 0)}`);
    expect(orphanBeamEnds, `${name}: beams ending where no column stands`).toBe(0);
    expect(loneColumns, `${name}: columns with no beam`).toBe(0);
    expect(spaces).toBe(0);
  });
  it("prints the table", () => {
    console.log("\n" + rows.join("\n"));
    void PX_PER_FT;
    void applyDetection;
  });
});
