import { describe, expect, it } from "vitest";
import { PX_PER_FT } from "@/lib/constants";
import { OBJECT_CATALOG } from "@/lib/catalog/objectCatalog";
import { buildModel, FLOOR_H, SLAB_T } from "@/lib/model3d/buildModel";
import { shapeParts, WALL_MOUNTED } from "@/lib/model3d/objects";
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

  it("a sloped roof crowns only the top floor; lower terraces stay flat slabs with a parapet", () => {
    const m = buildModel(templateProject("3 BHK Row House, G+2", { style: "pitched" }));
    expect(roles(m).has("roof")).toBe(true);
    // Terraces on the lower floors still get parapets, never a ridge that would cut into the walls above.
    expect(roles(m).has("parapet")).toBe(true);
    const roofTop = Math.min(...m.surfaces.filter((s) => s.role === "roof").flatMap((s) => s.positions.filter((_, i) => i % 3 === 1)));
    expect(roofTop).toBeGreaterThanOrEqual(2 * FLOOR_H - 1);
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

describe("objects", () => {
  const piece = (catalogId: string, x: number, y: number, w = 3, h = 3) => ({ id: catalogId, catalogId, name: catalogId, x: ft(x), y: ft(y), width: ft(w), height: ft(h), rotation: 0 });
  const base = (furniture: ReturnType<typeof piece>[]) => withFloors([{ rooms: [room("a", "bedroom", 0, 0, 12, 10)], furniture }]);
  it("renders furniture, fixtures and wiring points", () => {
    const m = buildModel(base([piece("bed-queen", 2, 2, 5, 6.5), piece("el-light", 6, 5, 1, 1), piece("el-fan", 8, 5, 1, 1), piece("el-socket-6a", 0, 3, 0.5, 0.5), piece("stairs", 9, 1, 3, 8), piece("tree", 20, 0, 4, 4), piece("totally-unknown", 9, 9, 2, 2)]));
    expect(roles(m).has("object")).toBe(true);
    expect(m.info.objects).toBe(7);
  });
  it("every piece adds geometry, including unknown symbols", () => {
    for (const id of ["bed-queen", "sofa-3", "refrigerator", "toilet", "wardrobe", "car", "stairs", "tree", "dining-6", "el-light", "el-fan", "el-ac", "totally-unknown"]) {
      const m = buildModel(base([piece(id, 3, 3, 3, 3)]));
      const objects = m.surfaces.filter((s) => s.role === "object").reduce((n, s) => n + s.positions.length, 0);
      expect(objects, id).toBeGreaterThan(0);
    }
  });
  it("follows the layer switches and the objects option", () => {
    const p = base([piece("bed-queen", 2, 2, 5, 6), piece("el-light", 6, 5, 1, 1)]);
    expect(buildModel(p, { objects: false }).info.objects).toBe(0);
    expect(buildModel({ ...p, layers: { ...p.layers, furniture: false } }).info.objects).toBe(1);
    expect(buildModel({ ...p, layers: { ...p.layers, wiring: false } }).info.objects).toBe(1);
  });
  it("cut-away and plan modes lower the walls and drop the roof", () => {
    const p = templateProject("3 BHK Family", { style: "pitched" });
    const full = buildModel(p);
    const cut = buildModel(p, { walls: "cutaway" });
    const plan = buildModel(p, { walls: "plan" });
    expect(cut.info.roofSections).toBe(0);
    expect(roles(cut).has("roof")).toBe(false);
    const wallTop = (m: ReturnType<typeof buildModel>) => Math.max(...m.surfaces.filter((s) => s.role === "wall").flatMap((s) => s.positions.filter((_, i) => i % 3 === 1)));
    expect(wallTop(cut)).toBeLessThan(wallTop(full) / 2);
    expect(wallTop(plan)).toBeLessThan(wallTop(cut));
    // Furniture is still all there, and ceiling items are lifted just above the wall tops.
    expect(cut.info.objects).toBe(full.info.objects);
    for (const m of [cut, plan]) for (const s of m.surfaces) for (const v of s.positions) expect(Number.isFinite(v)).toBe(true);
  });
  it("adds columns and beams only when asked, and every template stays finite with them", () => {
    const p = templateProject("3 BHK Row House, G+2");
    expect(roles(buildModel(p)).has("column")).toBe(false);
    const m = buildModel(p, { structure: true });
    expect(roles(m).has("column")).toBe(true);
    expect(roles(m).has("beam")).toBe(true);
    expect(m.structure?.columns.length).toBeGreaterThan(8);
    // Floors cut off above the shown ones do not get a frame.
    expect(buildModel(p, { structure: true, floors: 1 }).surfaces.find((s) => s.role === "column")!.positions.filter((_, i) => i % 3 === 1).every((v) => v <= FLOOR_H + 0.01)).toBe(true);
    for (const s of m.surfaces) for (const v of s.positions) expect(Number.isFinite(v)).toBe(true);
  });
  it("columns and beams switch independently", () => {
    const p = templateProject("3 BHK Family");
    const cols = buildModel(p, { columns: true });
    expect(roles(cols).has("column")).toBe(true);
    expect(roles(cols).has("beam")).toBe(false);
    const beams = buildModel(p, { beams: true });
    expect(roles(beams).has("beam")).toBe(true);
    expect(roles(beams).has("column")).toBe(false);
    expect(roles(buildModel(p)).has("beam")).toBe(false);
  });
  it("wiring in cut-away mode is flat on the floor, not hanging in the air", () => {
    const p = withFloors([{ rooms: [room("a", "bedroom", 0, 0, 12, 10)], furniture: [piece("el-switchboard", 0, 4, 0.5, 0.5), piece("el-light", 6, 5, 1, 1), piece("el-fan", 8, 5, 1, 1), piece("el-ac", 3, 0, 3, 1)] }]);
    const m = buildModel(p, { walls: "cutaway" });
    const overlay = m.surfaces.filter((s) => s.role === "overlay").flatMap((s) => s.positions.filter((_, i) => i % 3 === 1));
    expect(overlay.length).toBeGreaterThan(0);
    expect(Math.max(...overlay)).toBeLessThan(0.5);
    expect(m.surfaces.some((s) => s.color === "#dc2626" && s.role === "object")).toBe(false);
  });
  it("draws switch-to-light wiring runs, and only when wiring is on", () => {
    const p = base([piece("el-switchboard", 0, 4, 0.5, 0.5), piece("el-light", 6, 5, 1, 1), piece("el-fan", 8, 5, 1, 1)]);
    const on = buildModel(p, { wiring: true });
    expect(on.info.wireRuns).toBe(2);
    expect(on.surfaces.some((s) => s.color === "#dc2626")).toBe(true);
    const off = buildModel(p, { wiring: false, furniture: true });
    expect(off.info.wireRuns).toBe(0);
    expect(off.info.objects).toBe(0);
  });
  it("furniture and wiring switch independently", () => {
    const p = base([piece("bed-queen", 2, 2, 5, 6), piece("el-light", 6, 5, 1, 1)]);
    expect(buildModel(p, { furniture: true, wiring: false }).info.objects).toBe(1);
    expect(buildModel(p, { furniture: false, wiring: true }).info.objects).toBe(1);
  });
  it("keeps furniture on the right floor and inside the room", () => {
    const m = buildModel(base([piece("wardrobe", 1, 1, 6, 2)]));
    const o = m.surfaces.find((s) => s.role === "object")!;
    const ys = o.positions.filter((_, i) => i % 3 === 1);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ys)).toBeLessThan(FLOOR_H);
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
    expect(sanitizeProject(old).roof).toEqual({ style: "pitched", material: "tin", materials: {}, slateColor: "#5b6269", color: "#2f7d4f", pitch: 45, floors: {} });
    old.roof = { style: "<script>", color: "javascript:alert(1)", pitch: "x" };
    expect(sanitizeProject(old).roof).toEqual({ style: "flat", material: "tin", materials: {}, slateColor: "#5b6269", color: "#2f7d4f", pitch: 25, floors: {} });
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

describe("objects stand on the ground", () => {
  const ids = OBJECT_CATALOG.filter((i) => i.kind === "furniture").map((i) => i.id);
  it.each(ids)("%s has nothing hanging in the air", (id) => {
    if (/^stair|^stairs|^ceiling-fan$|^light-|^el-/.test(id)) return;
    const parts = shapeParts(id, 5, 4);
    if (!parts.length) return;
    const wall = WALL_MOUNTED.test(id);
    const lowest = Math.min(...parts.map((p) => p.y0));
    if (!wall) expect(lowest, "nothing touches the floor").toBeLessThan(0.03);
    for (const p of parts) {
      if (p.y0 < 0.03) continue;
      if (wall) continue;
      const held = parts.some((q) => q !== p && q.u0 < p.u1 && q.u1 > p.u0 && q.v0 < p.v1 && q.v1 > p.v0 && q.y0 - 0.03 <= p.y0 && p.y0 <= q.y1 + 0.03);
      expect(held, `a block at ${p.y0.toFixed(2)} ft is not resting on anything`).toBe(true);
    }
  });
});
