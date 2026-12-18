import { beforeEach, describe, expect, it } from "vitest";
import { PX_PER_FT } from "@/lib/constants";
import { OBJECT_CATALOG, symbolSrcFor } from "@/lib/catalog/objectCatalog";
import { POINT_DEFS, pointKindOf } from "@/lib/electrical/points";
import { floorPoints, ROOM_RECIPES, suggestPoints, wiringCsv, wiringReport } from "@/lib/electrical/wiring";
import { applyTemplateToProject, createDefaultProject, INDIAN_TEMPLATES } from "@/lib/plans/templates";
import { sanitizeProject } from "@/lib/storage/persistence";
import { usePlannerStore } from "@/lib/store/plannerStore";
import type { FloorPlan, FurniturePiece, Room } from "@/lib/types";

const ft = (n: number) => n * PX_PER_FT;
const floor = (p: Partial<FloorPlan> = {}): FloorPlan => ({ id: "f", name: "F", level: 0, rooms: [], walls: [], openings: [], furniture: [], measures: [], ...p });
const room = (id: string, type: Room["type"], x = 0, y = 0, w = ft(12), h = ft(10), extra: Partial<Room> = {}): Room => ({ id, type, name: id, x, y, width: w, height: h, rotation: 0, ...extra });
const templateFloor = (id: string): FloorPlan => applyTemplateToProject(createDefaultProject(), id).floors[0];
const piece = (catalogId: string, x: number, y: number): FurniturePiece => ({ id: `${catalogId}-${x}-${y}`, catalogId, name: catalogId, x, y, width: 10, height: 10, rotation: 0 });

describe("electrical catalog", () => {
  it("registers every point with a symbol file in the wiring group", () => {
    for (const d of POINT_DEFS) {
      const item = OBJECT_CATALOG.find((c) => c.id === d.catalogId);
      expect(item?.symbolGroup).toBe("wiring");
      expect(symbolSrcFor(d.catalogId)).toMatch(/^\/symbols\/india\/el-.*\.svg$/);
    }
    expect(new Set(OBJECT_CATALOG.map((c) => c.id)).size).toBe(OBJECT_CATALOG.length);
  });
  it("counts existing fan, light, AC and geyser symbols as points", () => {
    expect(pointKindOf("ceiling-fan")).toBe("fan");
    expect(pointKindOf("light-flush")).toBe("light");
    expect(pointKindOf("ac-unit")).toBe("ac");
    expect(pointKindOf("geyser")).toBe("geyser");
    expect(pointKindOf("sofa")).toBeNull();
  });
});

describe("wiring report", () => {
  it("assigns points to the room they sit in, including a rotated room", () => {
    const f = floor({ rooms: [room("hall", "living", 0, 0, ft(10), ft(10))], furniture: [piece("el-light", ft(5) - 5, ft(5) - 5), piece("el-light", ft(40), ft(40))] });
    const pts = floorPoints(f);
    expect(pts.map((p) => p.roomId)).toEqual(["hall", null]);
    const rotated = floor({ rooms: [room("r", "living", 0, 0, ft(20), ft(4), { rotation: 90 })], furniture: [piece("el-light", ft(10) - 5, ft(2) - 5)] });
    // Rotating 90° about the centre (10,2) turns the room into a tall strip; the centre point is still inside.
    expect(floorPoints(rotated)[0].roomId).toBe("r");
  });
  it("lists what a room is short of and warns about wet areas", () => {
    const f = floor({ rooms: [room("bath", "bathroom")], furniture: [piece("el-socket-6a", 20, 20)] });
    const row = wiringReport(f).rows[0];
    expect(row.missing.map((m) => m.kind)).toEqual(expect.arrayContaining(["light", "exhaust", "geyser"]));
    expect(row.warnings.join(" ")).toMatch(/wet area/);
    expect(row.warnings.join(" ")).toMatch(/No light/);
  });
  it("sizes circuits: 10 lighting points, 2 sockets per power circuit, dedicated AC and geyser", () => {
    const furniture = [
      ...Array.from({ length: 11 }, (_, i) => piece("el-light", 10 + i * 20, 10)),
      ...Array.from({ length: 3 }, (_, i) => piece("el-socket-16a", 10 + i * 20, 50)),
      piece("el-ac", 10, 90),
      piece("el-geyser", 50, 90),
    ];
    const names = wiringReport(floor({ furniture }), true).circuits.map((c) => c.name);
    expect(names[0]).toMatch(/2 circuits/);
    expect(names[1]).toMatch(/16 A power sockets \(2 circuits\)/);
    expect(names.join("|")).toMatch(/AC \(1 dedicated\)/);
    expect(names.join("|")).toMatch(/Geyser \(1 dedicated\)/);
  });
  it("asks for a DB only when none exists anywhere", () => {
    const f = floor({ furniture: [piece("el-light", 0, 0)] });
    expect(wiringReport(f, false).notes.join(" ")).toMatch(/distribution board/);
    expect(wiringReport(f, true).notes.join(" ")).not.toMatch(/No distribution board/);
  });
  it("writes a CSV row per room plus totals", () => {
    const csv = wiringCsv([floor({ rooms: [room("hall", "living")], furniture: [piece("el-fan", 20, 20)] })]);
    const lines = csv.split("\n");
    expect(lines[0]).toContain("Floor,Room,Light");
    expect(lines).toHaveLength(3);
  });
});

describe("suggestPoints", () => {
  it.each(INDIAN_TEMPLATES.map((t) => [t.name, t.id]))("wires %s up to its recipe, inside the right rooms, and is idempotent", (_name, id) => {
    const base = templateFloor(id);
    const added = suggestPoints(base);
    expect(added.length).toBeGreaterThan(10);
    const withPoints = { ...base, furniture: [...base.furniture, ...added] };
    for (const row of wiringReport(withPoints, true).rows) {
      const r = base.rooms.find((x) => x.id === row.roomId)!;
      // Only rooms too small to wire may stay short.
      if (Math.min(r.width, r.height) >= ft(3)) expect(row.missing, row.roomName).toEqual([]);
    }
    const addedIds = new Set(added.map((p) => p.id));
    expect(floorPoints(withPoints).filter((p) => addedIds.has(p.piece.id) && !p.roomId)).toEqual([]);
    expect(suggestPoints(withPoints)).toEqual([]);
  });
  it("adds one DB per home, and none when another floor has it", () => {
    const base = templateFloor(INDIAN_TEMPLATES[0].id);
    expect(suggestPoints(base).filter((p) => p.catalogId === "el-db")).toHaveLength(1);
    expect(suggestPoints(base, true).some((p) => p.catalogId === "el-db")).toBe(false);
  });
  it("covers every room type with a recipe", () => {
    for (const type of ["living", "bedroom", "kitchen", "bathroom", "toilet", "pooja", "balcony", "utility", "study", "store", "foyer", "parking", "staircase", "terrace", "dress", "dining", "master-bedroom", "other"] as const) expect(ROOM_RECIPES[type]).toBeDefined();
  });
});

describe("store and persistence", () => {
  beforeEach(() => usePlannerStore.setState({ project: createDefaultProject() }));
  it("adds points in one undoable step", () => {
    const s = () => usePlannerStore.getState();
    s().applyTemplate(INDIAN_TEMPLATES[0].id);
    const before = s().activeFloor().furniture.length;
    const n = s().addWiringPoints();
    expect(n).toBeGreaterThan(0);
    expect(s().activeFloor().furniture).toHaveLength(before + n);
    expect(s().addWiringPoints()).toBe(0);
    s().undo();
    expect(s().activeFloor().furniture).toHaveLength(before);
  });
  it("survives save and reload", () => {
    const s = () => usePlannerStore.getState();
    s().applyTemplate(INDIAN_TEMPLATES[0].id);
    s().addWiringPoints();
    const reloaded = sanitizeProject(JSON.parse(JSON.stringify(s().project)));
    expect(reloaded.floors[0].furniture.filter((p) => p.catalogId.startsWith("el-")).length).toBeGreaterThan(20);
  });
});
