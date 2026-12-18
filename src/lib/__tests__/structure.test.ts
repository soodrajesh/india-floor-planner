import { describe, expect, it } from "vitest";
import { PX_PER_FT } from "@/lib/constants";
import { applyTemplateToProject, createDefaultProject, INDIAN_TEMPLATES } from "@/lib/plans/templates";
import { beamDepth, beamGroups, columnSection, MAX_SPAN_FT, structureLayout } from "@/lib/structure/layout";
import type { FloorPlan, Room } from "@/lib/types";

const ft = (n: number) => n * PX_PER_FT;
const room = (id: string, x: number, y: number, w: number, h: number, extra: Partial<Room> = {}): Room => ({ id, type: "bedroom", name: id, x: ft(x), y: ft(y), width: ft(w), height: ft(h), rotation: 0, ...extra });
const floor = (rooms: Room[], level = 0): FloorPlan => ({ id: `f${level}`, name: `F${level}`, level, rooms, walls: [], openings: [], furniture: [], measures: [] });

describe("sizing rules", () => {
  it("columns grow with storeys", () => {
    expect(columnSection(1)).toEqual({ wMM: 230, dMM: 230 });
    expect(columnSection(2)).toEqual({ wMM: 230, dMM: 300 });
    expect(columnSection(3)).toEqual({ wMM: 300, dMM: 300 });
    expect(columnSection(4)).toEqual({ wMM: 300, dMM: 380 });
  });
  it("beam depth follows span, with floors and caps", () => {
    expect(beamDepth(10, 2)).toBe(300);
    expect(beamDepth(14, 2)).toBe(400);
    expect(beamDepth(10, 3)).toBe(380);
    expect(beamDepth(40, 2)).toBe(600);
  });
});

describe("structureLayout", () => {
  it("puts four columns and four beams on one room", () => {
    const s = structureLayout({ floors: [floor([room("a", 0, 0, 12, 10)])] });
    expect(s.columns).toHaveLength(4);
    expect(s.beams).toHaveLength(4);
    expect(s.warnings).toEqual([]);
  });
  it("shares columns and the wall beam between neighbours", () => {
    const s = structureLayout({ floors: [floor([room("a", 0, 0, 10, 10), room("b", 10, 0, 10, 10)])] });
    expect(s.columns).toHaveLength(6);
    expect(s.beams).toHaveLength(7);
  });
  it("splits a long wall with intermediate columns so no span exceeds the limit", () => {
    const s = structureLayout({ floors: [floor([room("a", 0, 0, 30, 10)])] });
    expect(s.columns.length).toBeGreaterThan(4);
    for (const b of s.beams) expect(b.spanFt).toBeLessThanOrEqual(MAX_SPAN_FT + 0.01);
  });
  it("sizes by storeys carried, carries columns down, and flags an overhang", () => {
    const stacked = structureLayout({ floors: [floor([room("a", 0, 0, 12, 10)], 0), floor([room("a", 0, 0, 12, 10)], 1)] });
    expect(stacked.columns.filter((c) => c.floor === 0)[0]).toMatchObject({ wMM: 230, dMM: 300 });
    expect(stacked.columns.filter((c) => c.floor === 1)[0]).toMatchObject({ wMM: 230, dMM: 230 });
    expect(stacked.warnings).toEqual([]);
    const offset = structureLayout({ floors: [floor([room("a", 0, 0, 12, 10)], 0), floor([room("a", 20, 20, 12, 10)], 1)] });
    expect(offset.warnings.join(" ")).toMatch(/outside the rooms/);
    // The upper floor columns always come down to the ground.
    for (const c of offset.columns.filter((c) => c.floor === 1)) expect(offset.columns.some((d) => d.floor === 0 && Math.hypot(d.x - c.x, d.y - c.y) < 1.2)).toBe(true);
  });
  it("ignores balconies and works on turned plans", () => {
    const withBalcony = structureLayout({ floors: [floor([room("a", 0, 0, 12, 10), room("b", 0, 10, 12, 4, { type: "balcony" })])] });
    expect(withBalcony.columns).toHaveLength(4);
    for (const deg of [30, 90, 137]) {
      const s = structureLayout({ floors: [floor([room("a", 0, 0, 12, 10, { rotation: deg })])] });
      expect(s.columns, `${deg}°`).toHaveLength(4);
      expect(s.beams, `${deg}°`).toHaveLength(4);
    }
  });
  it("lays out every built-in template with sane numbers", () => {
    for (const t of INDIAN_TEMPLATES) {
      const p = applyTemplateToProject(createDefaultProject(), t.id);
      const s = structureLayout(p);
      expect(s.columns.length, t.name).toBeGreaterThan(3);
      expect(s.beams.length, t.name).toBeGreaterThan(3);
      for (const b of s.beams) {
        expect(Number.isFinite(b.spanFt), t.name).toBe(true);
        expect(b.depthMM).toBeGreaterThanOrEqual(300);
      }
      expect(beamGroups(s).reduce((n, g) => n + g.count, 0)).toBe(s.beams.length);
    }
  });
});

describe("column economy", () => {
  it("does not put a column on every partition corner", () => {
    // Four small rooms in a 2x2 block: only the outside corners need columns while every span is within the limit.
    const s = structureLayout({ floors: [floor([room("a", 0, 0, 6, 6), room("b", 6, 0, 6, 6), room("c", 0, 6, 6, 6), room("d", 6, 6, 6, 6)])] });
    expect(s.columns.some((c) => Math.abs(c.x - 6) < 1 && Math.abs(c.y - 6) < 1)).toBe(false);
    expect(s.columns.length).toBeLessThanOrEqual(8);
  });
  it("a typical flat needs roughly one column per 30 sq ft or less", () => {
    for (const t of INDIAN_TEMPLATES.filter((x) => !/G\+/.test(x.name))) {
      const p = applyTemplateToProject(createDefaultProject(), t.id);
      const s = structureLayout(p);
      const area = p.floors[0].rooms.reduce((n, r) => n + (r.width * r.height) / PX_PER_FT ** 2, 0);
      expect(s.columns.length, t.name).toBeLessThanOrEqual(Math.ceil(area / 30) + 3);
    }
  });
});
