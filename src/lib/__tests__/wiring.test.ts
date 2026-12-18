import { beforeEach, describe, expect, it } from "vitest";
import { PX_PER_FT } from "@/lib/constants";
import { OBJECT_CATALOG, symbolSrcFor } from "@/lib/catalog/objectCatalog";
import { POINT_DEFS, pointKindOf } from "@/lib/electrical/points";
import { dbSchedule, dbScheduleCsv } from "@/lib/electrical/circuits";
import { controlLines } from "@/lib/electrical/lines";
import { floorToDxf } from "@/lib/export/dxf";
import { floorPoints, ROOM_RECIPES, suggestPoints, wiringCsv, wiringReport } from "@/lib/electrical/wiring";
import { applyTemplateToProject, createDefaultProject, INDIAN_TEMPLATES } from "@/lib/plans/templates";
import { allItems, itemPoints, rotateItems, rotatePoint } from "@/lib/geometry/transform";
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
  it("builds a DB schedule: lights apart from sockets, capped per circuit, dedicated ways for heavy loads", () => {
    const furniture = [
      ...Array.from({ length: 11 }, (_, i) => piece("el-light", 10 + i * 20, 10)),
      ...Array.from({ length: 9 }, (_, i) => piece("el-socket-6a", 10 + i * 20, 50)),
      piece("el-ac", 10, 90),
      piece("el-geyser", 50, 90),
      piece("el-induction", 90, 90),
      piece("el-washing", 130, 90),
    ];
    const s = dbSchedule([floor({ furniture })]);
    const by = (g: string) => s.rows.filter((r) => r.group === g);
    expect(by("lighting").map((r) => r.points)).toEqual([10, 1]);
    expect(by("socket").map((r) => r.points)).toEqual([8, 1]);
    for (const g of ["ac", "geyser", "induction", "washing"]) expect(by(g)).toHaveLength(1);
    expect(s.ways).toBe(8);
    expect(s.recommendedWays).toBe(12);
    expect(dbSchedule([floor({ furniture: Array.from({ length: 26 }, (_, i) => piece("el-ac", i * 12, 0)) })]).recommendedWays).toBeNull();
    expect(new Set(s.assignment.values()).size).toBe(8);
    expect(s.assignment.size).toBe(furniture.length);
    expect(s.heavyKw).toBe(6.8);
  });
  it("puts kitchen and utility 16 A sockets on their own heavier circuit and numbers ways across floors", () => {
    const k = floor({ id: "g", name: "Ground", rooms: [room("kit", "kitchen", 0, 0, ft(10), ft(8))], furniture: [piece("el-socket-16a", 20, 20), piece("el-fridge", 60, 20), piece("el-chimney", 100, 20)] });
    const up = floor({ id: "u", name: "First", rooms: [room("br", "bedroom", 0, 0, ft(10), ft(10))], furniture: [piece("el-light", 20, 20), piece("el-ac", 60, 20)] });
    const s = dbSchedule([k, up]);
    expect(s.rows.find((r) => r.group === "kitchen")).toMatchObject({ points: 3, floor: "Ground", breaker: "20 A RCBO" });
    expect(s.rows.map((r) => r.id)).toEqual(["K1", "AC1", "L1"]);
    expect(dbScheduleCsv(s).split("\n")).toHaveLength(4);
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
    expect(lines.slice(1, 3).map((l) => l.split(",")[1])).toEqual(["hall", "Total"]);
    expect(lines).toContain("DB schedule (indicative)");
  });
});

describe("suggestPoints", () => {
  it.each(INDIAN_TEMPLATES.map((t) => [t.name, t.id]))("wires %s up to its recipe, inside the right rooms, and is idempotent", (_name, id) => {
    const base = templateFloor(id);
    const added = suggestPoints(base);
    expect(added.length).toBeGreaterThan(10);
    const withPoints = { ...base, furniture: [...base.furniture, ...added] };
    // A crowded room may stay short rather than get a socket behind a wardrobe; that must stay rare.
    const wanted = added.length + wiringReport(withPoints, true).rows.reduce((n, r) => n + r.missing.reduce((m, x) => m + x.short, 0), 0);
    const short = wanted - added.length;
    expect(short / wanted, `${short} of ${wanted} points could not be placed`).toBeLessThan(0.08);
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

describe("placement quality on every template", () => {
  type Pt = { x: number; y: number };
  const corners = (p: FurniturePiece): Pt[] => {
    const c = { x: p.x + p.width / 2, y: p.y + p.height / 2 };
    return [
      { x: p.x, y: p.y },
      { x: p.x + p.width, y: p.y },
      { x: p.x + p.width, y: p.y + p.height },
      { x: p.x, y: p.y + p.height },
    ].map((q) => rotatePoint(q, c, p.rotation));
  };
  /** A thin strip along an opening, `m` px either side. */
  const strip = (pts: Pt[], m: number): Pt[] => {
    const [a, b] = pts;
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
    const n = { x: -u.y, y: u.x };
    return [
      { x: a.x - u.x * m - n.x * m, y: a.y - u.y * m - n.y * m },
      { x: b.x + u.x * m - n.x * m, y: b.y + u.y * m - n.y * m },
      { x: b.x + u.x * m + n.x * m, y: b.y + u.y * m + n.y * m },
      { x: a.x - u.x * m + n.x * m, y: a.y - u.y * m + n.y * m },
    ];
  };
  /** Separating-axis test for two convex polygons; touching edges do not count as overlap. */
  const overlap = (a: Pt[], b: Pt[]): boolean => {
    for (const poly of [a, b]) {
      for (let i = 0; i < poly.length; i++) {
        const p1 = poly[i];
        const p2 = poly[(i + 1) % poly.length];
        const axis = { x: p2.y - p1.y, y: p1.x - p2.x };
        const proj = (q: Pt[]) => q.map((v) => v.x * axis.x + v.y * axis.y);
        const pa = proj(a);
        const pb = proj(b);
        const eps = 1e-6 * Math.hypot(axis.x, axis.y);
        if (Math.max(...pa) <= Math.min(...pb) + eps || Math.max(...pb) <= Math.min(...pa) + eps) return false;
      }
    }
    return true;
  };
  const CEILING = ["el-light", "el-fan"];
  const HARD = /wardrobe|bookshelf|tall-cab|pantry|stair|walk-in|shower|bathtub|loft|bed-|bunk/;

  const issues = (f: FloorPlan) => {
    const added = suggestPoints(f);
    const wall = added.filter((p) => !CEILING.includes(p.catalogId));
    const doors = f.openings.filter((o) => o.type === "door").map((o) => strip(itemPoints(f, { kind: "opening", id: o.id }), 6));
    const windows = f.openings.filter((o) => o.type === "window").map((o) => strip(itemPoints(f, { kind: "opening", id: o.id }), 0.5));
    const tall = f.furniture.filter((p) => HARD.test(p.catalogId)).map(corners);
    const bad: string[] = [];
    for (const p of wall) {
      const b = corners(p);
      if (doors.some((d) => overlap(b, d))) bad.push(`${p.catalogId} in door zone`);
      if (p.catalogId !== "el-exhaust" && windows.some((w) => overlap(b, w))) bad.push(`${p.catalogId} on window`);
      if (tall.some((t) => overlap(b, t))) bad.push(`${p.catalogId} behind tall furniture`);
    }
    for (let i = 0; i < added.length; i++) for (let j = i + 1; j < added.length; j++) if (overlap(corners(added[i]), corners(added[j]))) bad.push(`${added[i].catalogId} overlaps ${added[j].catalogId}`);
    const outside = floorPoints({ ...f, furniture: added }).filter((p) => !p.roomId).length;
    if (outside) bad.push(`${outside} points outside every room`);
    return { added, bad };
  };

  it.each(INDIAN_TEMPLATES.map((t) => [t.name, t.id]))("%s: no wall point in a door, on a window, behind tall furniture, or on another point", (_n, id) => {
    expect(issues(templateFloor(id)).bad).toEqual([]);
  });

  it.each([37, 90, 180, 295])("a plan rotated %i degrees is wired just as cleanly", (deg) => {
    const base = templateFloor(INDIAN_TEMPLATES.find((t) => t.name === "3 BHK Family")!.id);
    const turned = rotateItems(base, allItems(base), deg);
    const { added, bad } = issues(turned);
    expect(added.length).toBeGreaterThan(50);
    expect(bad).toEqual([]);
  });

  it("copes with odd input: no rooms, no doors, tiny rooms, overlapping rooms", () => {
    expect(suggestPoints(floor())).toEqual([]);
    expect(wiringReport(floor()).rows).toEqual([]);
    const odd = floor({ rooms: [room("a", "bedroom", 0, 0, ft(12), ft(10)), room("tiny", "store", ft(20), 0, ft(2), ft(2)), room("b", "living", ft(12), 0, ft(12), ft(10)), room("sliver", "toilet", ft(30), 0, ft(2.5), ft(6))] });
    // Rooms that overlap each other are malformed; points must still be clean even if which room owns a point is ambiguous.
    expect(issues(floor({ rooms: [room("a", "bedroom", 0, 0, ft(12), ft(10)), room("b", "living", ft(10), 0, ft(12), ft(10))] })).bad).toEqual([]);
    const { added, bad } = issues(odd);
    expect(bad).toEqual([]);
    expect(added.length).toBeGreaterThan(8);
    const tiny = floorPoints({ ...odd, furniture: added }).filter((p) => p.roomId === "tiny");
    expect(tiny.length).toBeLessThanOrEqual(1);
    expect(wiringReport(odd).rows.find((r) => r.roomId === "tiny")!.warnings.join(" ")).toMatch(/narrow/);
    expect(suggestPoints({ ...odd, furniture: [...odd.furniture, ...added] })).toEqual([]);
  });

  it("puts a switch board beside a door in every room that has one", () => {
    let withDoor = 0;
    let near = 0;
    for (const t of INDIAN_TEMPLATES) {
      const f = templateFloor(t.id);
      const added = suggestPoints(f);
      const doors = f.openings.filter((o) => o.type === "door").map((o) => itemPoints(f, { kind: "opening", id: o.id }));
      for (const room of f.rooms) {
        const boards = added.filter((p) => p.catalogId === "el-switchboard" && floorPoints({ ...f, furniture: [p] })[0]?.roomId === room.id);
        if (!boards.length) continue;
        const roomDoors = doors.filter((d) => d.every((q) => pointInRoomForTest(room, q)));
        if (!roomDoors.length) continue;
        withDoor++;
        const b = boards[0];
        if (roomDoors.some((d) => Math.hypot(b.x + b.width / 2 - (d[0].x + d[1].x) / 2, b.y + b.height / 2 - (d[0].y + d[1].y) / 2) < ft(6))) near++;
      }
    }
    expect(withDoor).toBeGreaterThan(30);
    expect(near / withDoor).toBeGreaterThan(0.9);
  });

  it("scales lights and fans with room size", () => {
    const small = ROOM_RECIPES.living;
    const hall = floor({ rooms: [room("hall", "living", 0, 0, ft(24), ft(20))] });
    const wired = wiringReport(hall).rows[0].missing.find((m) => m.kind === "light")!.short;
    expect(wired).toBeGreaterThan(small.light!);
    const passage = wiringReport(floor({ rooms: [room("p", "other", 0, 0, ft(30), ft(3.5))] })).rows[0].missing.find((m) => m.kind === "light")!.short;
    expect(passage).toBeGreaterThanOrEqual(3);
  });
});

function pointInRoomForTest(r: Room, q: { x: number; y: number }) {
  const tol = 8;
  return q.x >= r.x - tol && q.x <= r.x + r.width + tol && q.y >= r.y - tol && q.y <= r.y + r.height + tol;
}

describe("control lines, layer and exports", () => {
  const centre = (p: FurniturePiece) => ({ x: p.x + p.width / 2, y: p.y + p.height / 2 });
  it("joins each light, fan and exhaust to the nearest switch board in the same room only", () => {
    const board = { ...piece("el-switchboard", 20, 20), id: "sb1", width: 24, height: 10 };
    const far = { ...piece("el-switchboard", 20, ft(30) + 20), id: "sb2", width: 24, height: 10 };
    const f = floor({
      rooms: [room("a", "bedroom", 0, 0, ft(12), ft(10)), room("b", "living", 0, ft(30), ft(12), ft(10))],
      furniture: [board, far, piece("el-light", 150, 100), piece("el-fan", 200, 60), piece("el-exhaust", 40, 150), piece("el-socket-6a", 60, 60), piece("el-light", 150, ft(30) + 100)],
    });
    const lines = controlLines(f);
    expect(lines.filter((l) => l.roomId === "a")).toHaveLength(3);
    for (const l of lines.filter((l) => l.roomId === "a")) expect(l.points.slice(0, 2)).toEqual([centre(board).x, centre(board).y]);
    expect(lines.filter((l) => l.roomId === "b")).toHaveLength(1);
    expect(controlLines(floor({ rooms: [room("a", "bedroom")], furniture: [piece("el-light", 50, 50)] }))).toEqual([]);
  });
  it("adds a Wiring layer that defaults on, survives reload, and toggles", () => {
    const project = createDefaultProject();
    expect(project.layers.wiring).toBe(true);
    const old = JSON.parse(JSON.stringify(project));
    delete old.layers.wiring;
    expect(sanitizeProject(old).layers.wiring).toBe(true);
    old.layers.wiring = false;
    expect(sanitizeProject(old).layers.wiring).toBe(false);
    usePlannerStore.setState({ project });
    usePlannerStore.getState().toggleLayer("wiring");
    expect(usePlannerStore.getState().project.layers.wiring).toBe(false);
  });
  it("exports wiring points on their own DXF layer", () => {
    const dxf = floorToDxf(floor({ furniture: [piece("el-light", 10, 10), piece("sofa", 80, 80)] }));
    expect(dxf).toContain("ELECTRICAL");
    expect(dxf.match(/\nFURNITURE\n/g)?.length).toBeGreaterThan(0);
  });
});
