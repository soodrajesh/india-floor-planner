import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PX_PER_FT } from "@/lib/constants";
import { newId } from "@/lib/id";
import { placeCatalogAt } from "@/lib/geometry/placement";
import { resizeFurnitureBox, resizeRoomJoined, resizeWallJoined } from "@/lib/geometry/joinedResize";
import { itemsInBox } from "@/lib/geometry/marquee";
import { resizeFromHandle } from "@/lib/geometry/resizeHandle";
import { straightenFloor } from "@/lib/geometry/straighten";
import { createDefaultProject } from "@/lib/plans/templates";
import { deleteStoredProject, listStoredProjects, loadStoredProject, saveProject, importProjectJson, exportProjectJson } from "@/lib/storage/persistence";
import { usePlannerStore } from "@/lib/store/plannerStore";
import { collectItems, pasteItems, removeItems, reorderItem, translateItems } from "@/lib/store/selectionOps";
import { reportError } from "@/lib/telemetry";
import type { FloorPlan, FurniturePiece, Opening, Room, Wall } from "@/lib/types";

const ft = (n: number) => n * PX_PER_FT;
const floor = (p: Partial<FloorPlan> = {}): FloorPlan => ({ id: "f", name: "F", level: 0, rooms: [], walls: [], openings: [], furniture: [], measures: [], ...p });
const room = (id: string, x = 0, y = 0, w = 100, h = 100): Room => ({ id, type: "other", name: id, x, y, width: w, height: h, rotation: 0 });
const wall = (id: string, x1: number, y1: number, x2: number, y2: number): Wall => ({ id, x1, y1, x2, y2, thickness: 12 });
const piece = (id: string, x = 0, y = 0): FurniturePiece => ({ id, catalogId: "sofa", name: id, x, y, width: 60, height: 30, rotation: 0 });
const door = (id: string, x = 0, y = 0): Opening => ({ id, type: "door", x, y, width: 36, rotation: 0 });
const store = () => usePlannerStore.getState();
const all = (f: FloorPlan) => [
  ...f.rooms.map((r) => ({ kind: "room" as const, id: r.id })),
  ...f.walls.map((r) => ({ kind: "wall" as const, id: r.id })),
  ...f.openings.map((r) => ({ kind: "opening" as const, id: r.id })),
  ...f.furniture.map((r) => ({ kind: "furniture" as const, id: r.id })),
  ...f.measures.map((r) => ({ kind: "measure" as const, id: r.id })),
];

describe("ids", () => {
  it("makes unique v4-shaped ids with and without crypto.randomUUID", () => {
    const shape = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    expect(newId()).toMatch(shape);
    const real = globalThis.crypto;
    vi.stubGlobal("crypto", { getRandomValues: real.getRandomValues.bind(real) });
    const a = newId();
    vi.stubGlobal("crypto", undefined);
    const b = newId();
    vi.unstubAllGlobals();
    expect(a).toMatch(shape);
    expect(b).toMatch(shape);
    expect(a).not.toBe(b);
  });
});

describe("telemetry", () => {
  it("logs and never throws without an endpoint", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => reportError(new Error("boom"), "test")).not.toThrow();
    expect(() => reportError("a string")).not.toThrow();
    expect(spy).toHaveBeenCalledTimes(2);
    spy.mockRestore();
  });
});

describe("selection operations", () => {
  const f = floor({ rooms: [room("r")], walls: [wall("w", 0, 0, 100, 0)], openings: [door("o")], furniture: [piece("p")], measures: [{ id: "m", x1: 0, y1: 0, x2: 10, y2: 0 }] });
  it("translates every kind", () => {
    const moved = translateItems(f, all(f), 5, 7);
    expect([moved.rooms[0].x, moved.walls[0].x2, moved.openings[0].y, moved.furniture[0].x, moved.measures[0].y2]).toEqual([5, 105, 7, 5, 7]);
  });
  it("removes, collects and pastes with new ids", () => {
    expect(all(removeItems(f, all(f)))).toEqual([]);
    const entries = collectItems(f, all(f));
    expect(entries).toHaveLength(5);
    const { floor: next, selection } = pasteItems(f, entries, 10, 10);
    expect(all(next)).toHaveLength(10);
    expect(selection).toHaveLength(5);
    expect(next.rooms[1].name).toBe("r copy");
    expect(new Set(all(next).map((i) => i.id)).size).toBe(10);
  });
  it("reorders each kind and ignores unknown ids", () => {
    const g = floor({ rooms: [room("a"), room("b")], walls: [wall("a", 0, 0, 1, 1), wall("b", 0, 0, 1, 1)], openings: [door("a"), door("b")], furniture: [piece("a"), piece("b")], measures: [{ id: "a", x1: 0, y1: 0, x2: 1, y2: 1 }, { id: "b", x1: 0, y1: 0, x2: 1, y2: 1 }] });
    for (const kind of ["room", "wall", "opening", "furniture", "measure"] as const) {
      const out = reorderItem(g, { kind, id: "a" }, "front");
      const list = kind === "room" ? out.rooms : kind === "wall" ? out.walls : kind === "opening" ? out.openings : kind === "furniture" ? out.furniture : out.measures;
      expect(list.map((x) => x.id)).toEqual(["b", "a"]);
      expect(reorderItem(out, { kind, id: "a" }, "back")).toBeDefined();
      expect(reorderItem(g, { kind, id: "zzz" }, "front")).toEqual(g);
    }
  });
});

describe("catalog placement", () => {
  const f = floor({ rooms: [room("r", 100, 100, 200, 100)] });
  const opts = { snapGrid: true, snapObjects: true };
  it("drops a room, a door seated on an edge, and a piece of furniture", () => {
    expect(placeCatalogAt("room-kitchen", 400, 400, f, opts)?.floor.rooms).toHaveLength(2);
    const d = placeCatalogAt("door-single", 200, 104, f, opts)!;
    expect(d.floor.openings[0]).toMatchObject({ y: 100, rotation: 0 });
    expect(placeCatalogAt("sofa", 400, 400, f, opts)?.floor.furniture).toHaveLength(1);
    expect(placeCatalogAt("nope", 0, 0, f, opts)).toBeNull();
  });
  it("leaves a door free when edge snapping is off", () => {
    const d = placeCatalogAt("door-single", 500, 500, f, { snapGrid: false, snapObjects: false })!;
    expect(d.floor.openings[0].y).toBe(500);
  });
});

describe("joined resize", () => {
  it("resizes height, x and y edits, and furniture boxes", () => {
    const f = floor({ rooms: [room("r", 0, 0, ft(10), ft(10))], walls: [wall("w", 0, ft(10), ft(10), ft(10))], furniture: [piece("p")] });
    expect(resizeRoomJoined(f, "r", "height", ft(14)).rooms[0].height).toBe(ft(14));
    expect(resizeRoomJoined(f, "r", "x", 50).rooms[0].x).toBe(50);
    expect(resizeRoomJoined(f, "r", "y", 50).rooms[0].y).toBe(50);
    expect(resizeRoomJoined(f, "missing", "width", 10)).toBe(f);
    expect(resizeRoomJoined(f, "r", "width", ft(10))).toBe(f);
    for (const field of ["x", "y", "width", "height"] as const) expect(resizeFurnitureBox(f, "p", field, 100).furniture[0]).toBeDefined();
    expect(resizeFurnitureBox(f, "nope", "x", 1)).toBe(f);
  });
  it("lengthens a vertical wall and moves joined corners and openings with it", () => {
    const f = floor({ walls: [wall("a", 0, 0, 0, ft(10)), wall("b", 0, ft(10), ft(10), ft(10))], openings: [door("d", -18, ft(10))] });
    const next = resizeWallJoined(f, "a", ft(14));
    expect(next.walls[0].y2).toBeCloseTo(ft(14));
    expect(next.walls[1].y1).toBeCloseTo(ft(14));
    expect(resizeWallJoined(f, "none", ft(3))).toBe(f);
    expect(resizeWallJoined(f, "a", ft(10))).toBe(f);
  });
});

describe("straighten", () => {
  it("snaps rooms, furniture rows and measures, and seats an opening on its wall", () => {
    const f = floor({
      rooms: [{ ...room("r", 5, 7, 250, 130), rotation: 4 }],
      walls: [wall("w", 0, 0, ft(10), 3), wall("v", ft(10), 3, ft(10) + 2, ft(8))],
      furniture: [piece("a", 3, 3), piece("b", 5, 4)],
      measures: [{ id: "m", x1: 3, y1: 5, x2: 100, y2: 99 }],
      openings: [{ ...door("d", ft(4), 20), rotation: 3 }],
    });
    const out = straightenFloor(f);
    expect(out.rooms[0].x % PX_PER_FT).toBe(0);
    expect(out.rooms[0].rotation).toBe(0);
    expect(out.walls[0].y1).toBe(out.walls[0].y2);
    expect(out.walls[1].x1).toBe(out.walls[1].x2);
    expect(out.furniture[0].x).toBe(out.furniture[1].x);
    expect(out.measures[0].x1 % PX_PER_FT).toBe(0);
    expect(out.openings[0].y).toBeCloseTo(0);
  });
});

describe("resize handles and marquee", () => {
  const box = { x: 100, y: 100, width: 100, height: 60, rotation: 0 };
  it("handles every edge, corner and rotated boxes", () => {
    for (const h of ["n", "s", "e", "w", "ne", "nw", "se", "sw"] as const) {
      expect(resizeFromHandle(box, h, { x: 150, y: 130 }, false).width).toBeGreaterThanOrEqual(12);
      expect(resizeFromHandle(box, h, { x: 320, y: 250 }, true).width).toBeGreaterThan(0);
    }
    const turned = resizeFromHandle({ ...box, rotation: 90 }, "e", { x: 150, y: 260 }, false);
    expect(turned.rotation).toBe(90);
  });
  it("selects measures and openings in a marquee", () => {
    const f = floor({ measures: [{ id: "m", x1: 0, y1: 0, x2: 50, y2: 0 }], openings: [door("d", 10, 0)] });
    expect(itemsInBox(f, -5, -5, 60, 10).map((i) => i.kind).sort()).toEqual(["measure", "opening"]);
  });
});

describe("browser storage", () => {
  let backing: Record<string, string>;
  beforeEach(() => {
    backing = {};
    vi.stubGlobal("window", {});
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => backing[k] ?? null,
      setItem: (k: string, v: string) => {
        backing[k] = v;
      },
      removeItem: (k: string) => delete backing[k],
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("lists, loads and deletes stored plans, newest first", () => {
    const a = createDefaultProject();
    a.name = "A";
    const b = createDefaultProject();
    b.name = "B";
    expect(saveProject(a)).toEqual({ ok: true });
    vi.useFakeTimers({ now: Date.now() + 5000 });
    saveProject(b);
    vi.useRealTimers();
    const list = listStoredProjects();
    expect(list.map((p) => p.name)).toEqual(["B", "A"]);
    expect(list[0].active).toBe(true);
    expect(loadStoredProject(a.id)?.name).toBe("A");
    expect(loadStoredProject("missing")).toBeNull();
    deleteStoredProject(a.id);
    expect(listStoredProjects()).toHaveLength(1);
  });

  it("keeps only the 10 most recent plans", () => {
    for (let i = 0; i < 12; i++) {
      vi.useFakeTimers({ now: Date.now() + i * 1000 });
      saveProject({ ...createDefaultProject(), name: `P${i}` });
      vi.useRealTimers();
    }
    expect(listStoredProjects()).toHaveLength(10);
  });

  it("survives corrupt storage and size limits", () => {
    backing["gharsketch-india-projects"] = "{not json";
    expect(listStoredProjects()).toEqual([]);
    expect(loadStoredProject("x")).toBeNull();
    expect(() => importProjectJson("x".repeat(11 * 1024 * 1024))).toThrow(/too large/);
    expect(importProjectJson(exportProjectJson(createDefaultProject())).floors).toHaveLength(1);
  });
});

describe("store: remaining actions", () => {
  beforeEach(() => {
    const project = createDefaultProject();
    project.floors[0].rooms = [room("r", 0, 0, 100, 100), room("s", 300, 0, 100, 100)];
    project.floors[0].furniture = [piece("p")];
    project.floors[0].openings = [door("d", 10, 0)];
    usePlannerStore.setState({ project, selection: [], historyPast: [], historyFuture: [], tool: "select" });
  });
  const pick = (...ids: Array<[string, string]>) => usePlannerStore.setState({ selection: ids.map(([kind, id]) => ({ kind, id }) as never) });

  it("flips, fills, names and reorders", () => {
    pick(["room", "r"], ["furniture", "p"], ["opening", "d"]);
    store().flipSelection("x");
    store().flipSelection("y");
    store().setSelectionFill("#ffeecc");
    const f = store().activeFloor();
    expect([f.rooms[0].flipX, f.rooms[0].flipY, f.furniture[0].fill, f.rooms[0].fill, f.openings[0].flipX]).toEqual([true, true, "#ffeecc", "#ffeecc", true]);
    pick(["room", "r"]);
    store().setSelectionName("  Hall  ");
    expect(store().activeFloor().rooms[0].name).toBe("Hall");
    store().setSelectionName("   ");
    expect(store().activeFloor().rooms[0].name).toBe("Hall");
    store().orderSelection("front");
    expect(store().activeFloor().rooms.at(-1)?.id).toBe("r");
  });

  it("nudges and resizes with the keyboard model", () => {
    pick(["room", "r"]);
    store().nudgeSelection(12, 0, true);
    expect(store().activeFloor().rooms[0].width).toBe(112);
    pick(["furniture", "p"]);
    store().nudgeSelection(12, 12, true);
    expect(store().activeFloor().furniture[0].height).toBe(42);
    pick(["opening", "d"]);
    store().nudgeSelection(12, 0, true);
    expect(store().activeFloor().openings[0].width).toBe(48);
    pick(["wall", "none"]);
    store().nudgeSelection(1, 1, true);
  });

  it("sets absolute rotation and opening width", () => {
    pick(["room", "r"]);
    store().setSelectionRotation(-90);
    expect(store().activeFloor().rooms[0].rotation).toBe(270);
    pick(["opening", "d"]);
    store().setSelectionFeet("width", 4);
    expect(store().activeFloor().openings[0].width).toBe(ft(4));
  });

  it("cuts and pastes, and tools clear drafts", () => {
    pick(["furniture", "p"]);
    store().cutSelection();
    expect(store().activeFloor().furniture).toHaveLength(0);
    store().pasteClipboard();
    expect(store().activeFloor().furniture).toHaveLength(1);
    store().armWall(0, 0);
    store().setTool("room");
    expect(store().wallDraft).toBeNull();
    store().armFootprint(10, 12, "l", "L");
    store().placeFootprint(10, 12, 400, 400, "l");
    expect(store().activeFloor().rooms.length).toBeGreaterThanOrEqual(4);
    store().cancelDrafts();
    expect(store().tool).toBe("select");
  });

  it("toggles selection and settings", () => {
    store().toggleSelect({ kind: "room", id: "r" });
    store().toggleSelect({ kind: "room", id: "r" });
    expect(store().selection).toHaveLength(0);
    store().toggleGrid();
    store().toggleSnap();
    store().toggleSnapObjects();
    store().toggleVastu();
    const p = store().project;
    expect([p.showGrid, p.snapToGrid, p.snapToObjects, p.showVastu]).toEqual([false, false, false, true]);
    store().setPlacementCatalogId("sofa");
    expect(store().consumeAt(50, 50)).toBe(true);
    expect(store().activeFloor().furniture).toHaveLength(2);
    expect(store().consumeAt(50, 50)).toBe(false);
    store().requestFitToPlan();
    expect(store().fitPlanNonce).toBeGreaterThan(0);
  });

  it("straightens and loads the sample plan, undoably", () => {
    store().straightenAll();
    store().load3Bhk();
    expect(store().activeFloor().rooms).toHaveLength(16);
    store().undo();
    expect(store().activeFloor().rooms).toHaveLength(2);
    store().newProject();
    expect(store().historyPast).toHaveLength(0);
  });

  it("settles a dropped door onto the nearest edge", () => {
    store().updateOpening("d", { x: 20, y: 6 });
    store().settleOpening("d");
    expect(store().activeFloor().openings[0].y).toBe(0);
  });
});
