import { describe, expect, it } from "vitest";
import { PX_PER_FT } from "@/lib/constants";
import { buildModel, roofStyleFor } from "@/lib/model3d/buildModel";
import { applyTemplateToProject, createDefaultProject } from "@/lib/plans/templates";
import { sanitizeProject } from "@/lib/storage/persistence";
import type { Project } from "@/lib/types";

const house = () => applyTemplateToProject(createDefaultProject(), "3bhk-row-g2");
const area = (p: Project, role: string, opts = {}) => buildModel(p, opts).surfaces.filter((s) => s.role === role).reduce((n, s) => n + s.positions.length, 0);

describe("roof by floor", () => {
  it("defaults: the top floor follows the project style, lower floors are flat", () => {
    const p = { ...house(), roof: { ...house().roof, style: "pitched" as const } };
    const [g, f1, f2] = [...p.floors].sort((a, b) => a.level - b.level);
    expect(roofStyleFor(p, f2.id)).toBe("pitched");
    expect(roofStyleFor(p, f1.id)).toBe("flat");
    expect(roofStyleFor(p, g.id)).toBe("flat");
  });
  it("a floor can be set sloped on its own and gets a roof", () => {
    const p = house();
    const mid = [...p.floors].sort((a, b) => a.level - b.level)[1];
    const flat = area(p, "roof");
    const sloped = area({ ...p, roof: { ...p.roof, floors: { [mid.id]: "pitched" } } }, "roof");
    expect(flat).toBe(0);
    expect(sloped).toBeGreaterThan(0);
  });
  it("keeps per-floor choices through save and load, and drops junk", () => {
    const p = house();
    const id = p.floors[0].id;
    const back = sanitizeProject(JSON.parse(JSON.stringify({ ...p, roof: { ...p.roof, floors: { [id]: "pitched", x: "bogus" } } })));
    expect(back.roof.floors).toEqual({ [id]: "pitched" });
    expect(sanitizeProject(JSON.parse(JSON.stringify({ ...p, roof: { style: "flat" } }))).roof.floors).toEqual({});
  });
});

describe("rooftop room that only holds tanks", () => {
  it("is an open terrace: no sloped roof over it", () => {
    const p = house();
    const top = [...p.floors].sort((a, b) => a.level - b.level).at(-1)!;
    const w = 14 * PX_PER_FT;
    const room = { id: "t", type: "other" as const, name: "Room", x: 5000, y: 5000, width: w, height: w, rotation: 0, fill: "#fff" };
    const tank = { id: "tk", catalogId: "water-tank", name: "Water Tank", x: 5000 + 24, y: 5000 + 24, width: 96, height: 96, rotation: 0, fill: "#bfdbfe" };
    const withTank = { ...p, roof: { ...p.roof, style: "pitched" as const }, floors: p.floors.map((f) => (f.id === top.id ? { ...f, rooms: [...f.rooms, room], furniture: [...f.furniture, tank] } : f)) };
    const without = { ...withTank, floors: withTank.floors.map((f) => (f.id === top.id ? { ...f, furniture: f.furniture.filter((x) => x.id !== "tk") } : f)) };
    // With only a tank inside, the room is a terrace (railing, no roof); empty it stays an ordinary room and is roofed.
    expect(area(withTank, "roof")).toBeLessThan(area(without, "roof"));
    expect(area(withTank, "rail")).toBeGreaterThan(area(without, "rail"));
  });
});

describe("drawn walls", () => {
  it("get door and window cut-outs like room edges do", () => {
    const p = house();
    // Cover every room edge with a drawn wall, as someone using the Wall tool would.
    const f0 = p.floors[0];
    const walls = f0.rooms.flatMap((r, i) => [
      { id: `a${i}`, x1: r.x, y1: r.y, x2: r.x + r.width, y2: r.y, thickness: 8 },
      { id: `b${i}`, x1: r.x + r.width, y1: r.y, x2: r.x + r.width, y2: r.y + r.height, thickness: 8 },
      { id: `c${i}`, x1: r.x, y1: r.y + r.height, x2: r.x + r.width, y2: r.y + r.height, thickness: 8 },
      { id: `d${i}`, x1: r.x, y1: r.y, x2: r.x, y2: r.y + r.height, thickness: 8 },
    ]);
    const drawn = { ...p, floors: [{ ...f0, walls }, ...p.floors.slice(1)] };
    const glass = (m: Project) => buildModel(m, { floors: 1 }).surfaces.filter((s) => s.role === "glass").reduce((n, s) => n + s.positions.length, 0);
    expect(glass(drawn)).toBeGreaterThanOrEqual(glass({ ...p, floors: [{ ...f0, walls: [] }, ...p.floors.slice(1)] }));
    // Wall pieces get cut: more wall triangles than solid walls would give.
    const solid = buildModel({ ...drawn, floors: [{ ...f0, walls, openings: [] }, ...p.floors.slice(1)] }, { floors: 1 }).surfaces.filter((s) => s.role === "wall").reduce((n, s) => n + s.positions.length, 0);
    const cut = buildModel(drawn, { floors: 1 }).surfaces.filter((s) => s.role === "wall").reduce((n, s) => n + s.positions.length, 0);
    expect(cut).toBeGreaterThan(solid);
  });
});

describe("terrace with a planter", () => {
  it("is still an open terrace when it holds tanks and a planter", () => {
    const p = house();
    const top = [...p.floors].sort((a, b) => a.level - b.level).at(-1)!;
    const room = { id: "t", type: "other" as const, name: "Room", x: 5000, y: 5000, width: 336, height: 336, rotation: 0, fill: "#fff" };
    const mk = (id: string, catalogId: string) => ({ id, catalogId, name: id, x: 5030, y: 5030, width: 48, height: 24, rotation: 0, fill: "#fff" });
    const base = { ...p, roof: { ...p.roof, style: "pitched" as const }, floors: p.floors.map((f) => (f.id === top.id ? { ...f, rooms: [...f.rooms, room], furniture: [...f.furniture, mk("a", "water-tank"), mk("b", "balcony-planters")] } : f)) };
    const bed = { ...base, floors: base.floors.map((f) => (f.id === top.id ? { ...f, furniture: [...f.furniture, mk("c", "bed-queen")] } : f)) };
    const roof = (m: Project) => buildModel(m).surfaces.filter((s) => s.role === "roof").reduce((n, s) => n + s.positions.length, 0);
    expect(roof(bed)).toBeGreaterThan(roof(base));
  });
});

describe("roof under an open terrace", () => {
  it("stays flat when the floor below is sloped", () => {
    const p = house();
    const sorted = [...p.floors].sort((a, b) => a.level - b.level);
    const [mid, top] = [sorted[1], sorted[2]];
    const w = 12 * PX_PER_FT;
    // The top floor is a terrace sitting over part of the middle floor's roof.
    const terrace = { id: "tr", type: "terrace" as const, name: "Terrace", x: mid.rooms[0].x, y: mid.rooms[0].y, width: w, height: w, rotation: 0, fill: "#fff" };
    // Roof area seen from above, in sq ft.
    const plan = (m: Project) => {
      let a = 0;
      for (const sf of buildModel({ ...m, roof: { ...m.roof, floors: { [mid.id]: "pitched" as const, [top.id]: "flat" as const } } }).surfaces.filter((x) => x.role === "roof")) {
        const q = sf.positions;
        for (let k = 0; k < q.length; k += 9) a += Math.abs((q[k + 3] - q[k]) * (q[k + 8] - q[k + 2]) - (q[k + 6] - q[k]) * (q[k + 5] - q[k + 2])) / 2;
      }
      return a;
    };
    const bare = { ...p, floors: p.floors.map((f) => (f.id === top.id ? { ...f, rooms: [] } : f)) };
    const withTerrace = { ...bare, floors: bare.floors.map((f) => (f.id === top.id ? { ...f, rooms: [terrace] } : f)) };
    expect(plan(bare) - plan(withTerrace)).toBeGreaterThan(30);
  });
});

describe("Himachal slate roof", () => {
  const sloped = (material: "tin" | "slate"): Project => {
    const p = house();
    return { ...p, roof: { ...p.roof, style: "pitched", material, color: p.roof.color, slateColor: "#5b6269" } };
  };
  it("is built in courses with shadow lines, so it has far more pieces than tin", () => {
    const count = (m: Project) => buildModel(m).surfaces.filter((s) => s.role === "roof").reduce((n, s) => n + s.positions.length, 0);
    expect(count(sloped("slate"))).toBeGreaterThan(count(sloped("tin")) * 4);
  });
  it("covers the same ground as tin on the same slope and stays finite", () => {
    const m = buildModel(sloped("slate"));
    for (const s of m.surfaces) for (const v of s.positions) expect(Number.isFinite(v)).toBe(true);
    const tops = (x: Project) => buildModel(x).bounds.max[1];
    // A deeper eave can only lower the lowest edge; the ridge stays where the slope puts it.
    expect(Math.abs(tops(sloped("slate")) - tops(sloped("tin")))).toBeLessThan(0.1);
  });
  it("is saved with the plan, and anything else falls back to tin", () => {
    const p = sloped("slate");
    expect(sanitizeProject(JSON.parse(JSON.stringify(p))).roof.material).toBe("slate");
    expect(sanitizeProject(JSON.parse(JSON.stringify({ ...p, roof: { ...p.roof, material: "gold" } }))).roof.material).toBe("tin");
  });
});

describe("mixed roof materials", () => {
  it("lets one floor be slate and another tin", () => {
    const p = house();
    const [, mid, top] = [...p.floors].sort((a, b) => a.level - b.level);
    const mixed: Project = { ...p, roof: { ...p.roof, style: "pitched", floors: { [mid.id]: "pitched" }, materials: { [top.id]: "slate", [mid.id]: "tin" } } };
    const colors = new Set(buildModel(mixed).surfaces.filter((s) => s.role === "roof").map((s) => s.color));
    // Tin is one flat colour; slate is many tones.
    expect(colors.has(p.roof.color)).toBe(true);
    expect(colors.size).toBeGreaterThan(5);
    const back = sanitizeProject(JSON.parse(JSON.stringify(mixed)));
    expect(back.roof.materials).toEqual({ [top.id]: "slate", [mid.id]: "tin" });
  });
  it("opens a plan saved with the single slate colour", () => {
    const p = house();
    const old = JSON.parse(JSON.stringify(p));
    old.roof = { style: "pitched", material: "slate", color: "#454c53", pitch: 35 };
    const back = sanitizeProject(old);
    expect(back.roof.slateColor).toBe("#454c53");
    expect(back.roof.color).toBe(p.roof.color);
  });
});

describe("G+3 and taller", () => {
  it("builds four floors, each with its own roof style, material and structure", () => {
    const p = house();
    const sorted = [...p.floors].sort((a, b) => a.level - b.level);
    const copy = (f: (typeof sorted)[number], level: number, id: string) => ({
      ...f,
      id,
      level,
      name: `Floor ${level}`,
      rooms: f.rooms.map((r) => ({ ...r, id: `${id}-${r.id}` })),
      walls: f.walls.map((w) => ({ ...w, id: `${id}-${w.id}` })),
      openings: f.openings.map((o) => ({ ...o, id: `${id}-${o.id}` })),
      furniture: f.furniture.map((o) => ({ ...o, id: `${id}-${o.id}` })),
    });
    const four: Project = { ...p, floors: [...sorted, copy(sorted[2], 3, "f3")] };
    const [g, f1, f2, f3] = four.floors;
    const mixed: Project = { ...four, roof: { ...four.roof, style: "pitched", floors: { [f1.id]: "pitched", [f2.id]: "flat" }, materials: { [f3.id]: "slate", [f1.id]: "tin" } } };
    expect(roofStyleFor(mixed, f3.id)).toBe("pitched");
    expect(roofStyleFor(mixed, g.id)).toBe("flat");
    const m = buildModel(mixed, { columns: true, beams: true });
    expect(m.info.floors).toBe(4);
    expect(m.info.height).toBeGreaterThan(40);
    for (const s of m.surfaces) for (const v of s.positions) expect(Number.isFinite(v)).toBe(true);
    const colors = new Set(m.surfaces.filter((s) => s.role === "roof").map((s) => s.color));
    expect(colors.has(four.roof.color)).toBe(true);
    expect(colors.size).toBeGreaterThan(5);
    expect(m.structure?.floors.length).toBe(4);
  });
});

describe("open sides", () => {
  const two = (open?: Array<"top" | "right" | "bottom" | "left">): Project => {
    const p = createDefaultProject();
    const w = 12 * PX_PER_FT;
    const mk = (id: string, x: number, o?: typeof open) => ({ id, type: "living" as const, name: id, x, y: 0, width: w, height: w, rotation: 0, fill: "#fff", openSides: o });
    return { ...p, floors: [{ ...p.floors[0], rooms: [mk("a", 0, open), mk("b", w)], walls: [], openings: [], furniture: [], measures: [] }] };
  };
  const wallArea = (m: Project) => buildModel(m).surfaces.filter((s) => s.role === "wall").reduce((n, s) => n + s.positions.length, 0);
  it("drops that side's wall, and the neighbour's matching wall with it", () => {
    const closed = wallArea(two());
    const oneSide = wallArea(two(["right"]));
    // Both rooms' walls on the shared line go: two walls, not one.
    const solo = wallArea({ ...two(["left"]) });
    expect(oneSide).toBeLessThan(closed);
    expect(solo).toBeLessThan(closed);
    expect(closed - oneSide).toBeGreaterThan(closed - solo);
  });
  it("is saved and sanitised", () => {
    const back = sanitizeProject(JSON.parse(JSON.stringify(two(["right", "left"]))));
    expect(back.floors[0].rooms[0].openSides).toEqual(["right", "left"]);
    const junk = JSON.parse(JSON.stringify(two()));
    junk.floors[0].rooms[0].openSides = ["right", "bogus", 4];
    expect(sanitizeProject(junk).floors[0].rooms[0].openSides).toEqual(["right"]);
  });
});

describe("adding wiring points", () => {
  it("shows the wiring layer if it was hidden", async () => {
    const { usePlannerStore } = await import("@/lib/store/plannerStore");
    const p = house();
    usePlannerStore.setState({ project: { ...p, layers: { ...p.layers, wiring: false }, floors: p.floors.map((f) => ({ ...f, furniture: [] })) }, historyPast: [], historyFuture: [] } as never);
    const n = usePlannerStore.getState().addWiringPoints();
    expect(n).toBeGreaterThan(0);
    expect(usePlannerStore.getState().project.layers.wiring).toBe(true);
  });
});
