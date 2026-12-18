import { describe, expect, it } from "vitest";
import { PX_PER_FT } from "@/lib/constants";
import { buildModel, FLOOR_H, SLAB_T } from "@/lib/model3d/buildModel";
import { decompose, makeFrame, rasterize, type Frame } from "@/lib/model3d/footprint";
import { applyTemplateToProject, createDefaultProject, INDIAN_TEMPLATES } from "@/lib/plans/templates";
import { sanitizeProject } from "@/lib/storage/persistence";
import { usePlannerStore } from "@/lib/store/plannerStore";
import type { FloorPlan, Opening, Project, Room } from "@/lib/types";

const ft = (n: number) => n * PX_PER_FT;
const room = (id: string, type: Room["type"], x: number, y: number, w: number, h: number, extra: Partial<Room> = {}): Room => ({ id, type, name: id, x: ft(x), y: ft(y), width: ft(w), height: ft(h), rotation: 0, ...extra });
const opening = (id: string, type: Opening["type"], x: number, y: number, w: number, extra: Partial<Opening> = {}): Opening => ({ id, type, x: ft(x), y: ft(y), width: ft(w), rotation: 0, ...extra });
const withFloors = (floors: Array<Partial<FloorPlan>>, roof: Partial<Project["roof"]> = {}): Project => {
  const p = createDefaultProject();
  return { ...p, roof: { ...p.roof, ...roof }, floors: floors.map((f, i) => ({ id: `f${i}`, name: `F${i}`, level: i, rooms: [], walls: [], openings: [], furniture: [], measures: [], ...f })), activeFloorId: "f0" };
};
const roles = (m: ReturnType<typeof buildModel>) => new Set(m.surfaces.map((s) => s.role));
const templateProject = (name: string, roof: Partial<Project["roof"]> = {}) => {
  const p = applyTemplateToProject(createDefaultProject(), INDIAN_TEMPLATES.find((t) => t.name === name)!.id);
  return { ...p, roof: { ...p.roof, ...roof } };
};

describe("model3d", () => {
  it("an empty plan builds an empty model", () => {
    const m = buildModel(createDefaultProject());
    expect(m.surfaces).toEqual([]);
    expect(m.info.roofSections).toBe(0);
  });

  it("a single room gets slab, floor, four walls and a roof section", () => {
    const m = buildModel(withFloors([{ rooms: [room("a", "bedroom", 0, 0, 12, 10)] }]));
    expect(roles(m)).toEqual(new Set(["slab", "floor", "wall", "parapet"]));
    expect(m.info).toMatchObject({ floors: 1, floorsTotal: 1, roofSections: 1 });
    // Walls rise a floor height less the slab, then slab and parapet.
    expect(m.bounds.max[1]).toBeCloseTo(FLOOR_H - SLAB_T + SLAB_T + 2.5, 5);
    expect(m.bounds.min[1]).toBeCloseTo(-SLAB_T, 5);
    expect(m.bounds.max[0] - m.bounds.min[0]).toBeGreaterThan(12);
  });

  it("cuts doors and windows out of the wall and fills windows with glass", () => {
    const plain = buildModel(withFloors([{ rooms: [room("a", "bedroom", 0, 0, 12, 10)] }]));
    const cut = buildModel(
      withFloors([{ rooms: [room("a", "bedroom", 0, 0, 12, 10)], openings: [opening("w", "window", 3, 0, 4, { style: "standard" }), opening("d", "door", 0, 10, 3, { style: "single" })] }]),
    );
    expect(roles(plain).has("glass")).toBe(false);
    expect(roles(cut).has("glass")).toBe(true);
    // The door is on an outside wall, so it gets a leaf; the wall has less area where the openings are.
    expect(roles(cut).has("door")).toBe(true);
    const wallArea = (m: ReturnType<typeof buildModel>) =>
      m.surfaces.filter((s) => s.role === "wall").reduce((a, s) => {
        let sum = 0;
        for (let k = 0; k < s.positions.length; k += 9) {
          const [ax, ay, az, bx, by, bz, cx, cy, cz] = s.positions.slice(k, k + 9);
          const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
          sum += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
        }
        return a + sum;
      }, 0);
    expect(wallArea(cut)).toBeLessThan(wallArea(plain));
  });

  it("an inside door is an open gap: no leaf", () => {
    const m = buildModel(
      withFloors([{ rooms: [room("a", "bedroom", 0, 0, 10, 10), room("b", "living", 10, 0, 10, 10)], openings: [opening("d", "door", 10 - 1.5, 5, 3, { rotation: 90, style: "single" })] }]),
    );
    expect(roles(m).has("door")).toBe(false);
  });

  it("flat roofs get a parapet, sloped roofs get sheets and gables, in the chosen colour", () => {
    const flat = buildModel(templateProject("3 BHK Family", { style: "flat" }));
    expect(roles(flat).has("parapet")).toBe(true);
    expect(roles(flat).has("roof")).toBe(false);
    const pitched = buildModel(templateProject("3 BHK Family", { style: "pitched", color: "#b5533c", pitch: 30 }));
    expect(roles(pitched).has("roof")).toBe(true);
    expect(roles(pitched).has("gable")).toBe(true);
    expect(roles(pitched).has("parapet")).toBe(false);
    expect(pitched.surfaces.find((s) => s.role === "roof")!.color).toBe("#b5533c");
    expect(pitched.info.roofSections).toBeGreaterThan(0);
    // A steeper roof is taller.
    const steep = buildModel(templateProject("3 BHK Family", { style: "pitched", pitch: 40 }));
    const gentle = buildModel(templateProject("3 BHK Family", { style: "pitched", pitch: 15 }));
    expect(steep.bounds.max[1]).toBeGreaterThan(gentle.bounds.max[1]);
  });

  it("stacks floors and lets you cut away the roof or the upper floors", () => {
    const house = templateProject("3 BHK House, G+1");
    const both = buildModel(house);
    expect(both.info).toMatchObject({ floors: 2, floorsTotal: 2 });
    expect(both.bounds.max[1]).toBeGreaterThan(FLOOR_H * 2 - 1);
    const ground = buildModel(house, { floors: 1 });
    expect(ground.info.floors).toBe(1);
    expect(ground.bounds.max[1]).toBeLessThan(both.bounds.max[1]);
    const noRoof = buildModel(house, { roof: false });
    expect(roles(noRoof).has("parapet")).toBe(false);
    expect(noRoof.info.roofSections).toBe(0);
  });

  it("balconies get a rail, not a wall, on their open sides", () => {
    const m = buildModel(withFloors([{ rooms: [room("l", "living", 0, 0, 12, 10), room("b", "balcony", 0, 10, 12, 4)] }]));
    expect(roles(m).has("rail")).toBe(true);
    expect(roles(m).has("post")).toBe(true);
  });

  it.each(INDIAN_TEMPLATES.map((t) => t.name))("%s builds clean in both roof styles, inside sensible bounds", (name) => {
    for (const style of ["flat", "pitched"] as const) {
      const project = templateProject(name, { style });
      const m = buildModel(project);
      expect(m.surfaces.length).toBeGreaterThan(3);
      for (const s of m.surfaces) {
        expect(s.positions.length % 9).toBe(0);
        for (const v of s.positions) expect(Number.isFinite(v)).toBe(true);
      }
      const floors = project.floors.length;
      expect(m.info.floors).toBe(floors);
      // Within the plan's own extent plus eaves, and no taller than the floors plus a roof.
      const rooms = project.floors.flatMap((f) => f.rooms);
      const minX = Math.min(...rooms.map((r) => r.x)) / PX_PER_FT;
      const maxX = Math.max(...rooms.map((r) => r.x + r.width)) / PX_PER_FT;
      expect(m.bounds.min[0]).toBeGreaterThan(minX - 3);
      expect(m.bounds.max[0]).toBeLessThan(maxX + 3);
      expect(m.bounds.max[1]).toBeGreaterThan(floors * FLOOR_H - 1);
      expect(m.bounds.max[1]).toBeLessThan(floors * FLOOR_H + 14);
      expect(m.info.roofSections).toBeGreaterThan(0);
    }
  });

  it("a rotated plan gets a roof just as aligned", () => {
    const base = templateProject("3 BHK Family", { style: "pitched" });
    const before = buildModel(base).info.roofSections;
    usePlannerStore.setState({ project: base });
    usePlannerStore.getState().rotatePlan(37);
    const turned = usePlannerStore.getState().project;
    const after = buildModel(turned);
    expect(Math.abs(after.info.roofSections - before)).toBeLessThanOrEqual(2);
    for (const s of after.surfaces) for (const v of s.positions) expect(Number.isFinite(v)).toBe(true);
    usePlannerStore.setState({ project: createDefaultProject() });
  });
});

describe("footprint decomposition", () => {
  const frameFor = (rooms: Room[]): Frame => makeFrame(rooms, 0);
  it("covers every filled cell exactly once", () => {
    // An L, a plus and a block with a hole: awkward shapes for a greedy cover.
    const shapes: Room[][] = [
      [room("a", "living", 0, 0, 20, 10), room("b", "living", 0, 10, 8, 10)],
      [room("a", "living", 10, 0, 10, 30), room("b", "living", 0, 10, 30, 10)],
      [room("a", "living", 0, 0, 30, 6), room("b", "living", 0, 24, 30, 6), room("c", "living", 0, 6, 6, 18), room("d", "living", 24, 6, 6, 18)],
    ];
    for (const rooms of shapes) {
      const frame = frameFor(rooms);
      const cells = rasterize(rooms, frame);
      const filled = cells.reduce((n, v) => n + v, 0);
      const seen = new Uint8Array(cells.length);
      let area = 0;
      for (const r of decompose(cells, frame)) {
        for (let y = r.r0; y < r.r1; y++)
          for (let x = r.c0; x < r.c1; x++) {
            expect(cells[y * frame.cols + x], "rectangle strays outside the footprint").toBe(1);
            expect(seen[y * frame.cols + x], "cells covered twice").toBe(0);
            seen[y * frame.cols + x] = 1;
            area++;
          }
      }
      expect(area).toBe(filled);
    }
  });
});

describe("roof setting", () => {
  it("defaults to flat, is saved, validated and clamped", () => {
    const project = createDefaultProject();
    expect(project.roof).toMatchObject({ style: "flat", pitch: 25 });
    const old = JSON.parse(JSON.stringify(project));
    delete old.roof;
    expect(sanitizeProject(old).roof.style).toBe("flat");
    old.roof = { style: "pitched", color: "#2f7d4f", pitch: 999 };
    expect(sanitizeProject(old).roof).toEqual({ style: "pitched", color: "#2f7d4f", pitch: 45 });
    old.roof = { style: "<script>", color: "javascript:alert(1)", pitch: "x" };
    expect(sanitizeProject(old).roof).toEqual({ style: "flat", color: "#2f7d4f", pitch: 25 });
  });
  it("changes through the store without touching undo history", () => {
    usePlannerStore.setState({ project: createDefaultProject(), past: [], future: [] } as never);
    const s = () => usePlannerStore.getState();
    const depth = (s() as unknown as { past: unknown[] }).past.length;
    s().setRoof({ style: "pitched", pitch: 5 });
    expect(s().project.roof).toMatchObject({ style: "pitched", pitch: 10 });
    s().setRoof({ color: "#b5533c" });
    expect(s().project.roof).toMatchObject({ style: "pitched", color: "#b5533c" });
    expect((s() as unknown as { past: unknown[] }).past.length).toBe(depth);
  });
});
