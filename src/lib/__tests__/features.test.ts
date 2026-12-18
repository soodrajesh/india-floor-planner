import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PX_PER_FT } from "@/lib/constants";
import { floorToDxf } from "@/lib/export/dxf";
import { floorSchedule, scheduleCsv } from "@/lib/export/schedule";
import { decodeShareFragment, encodeShareFragment, hasShareFragment } from "@/lib/export/shareLink";
import { computeGuides, guideTargets } from "@/lib/geometry/guides";
import { snapToEdge } from "@/lib/geometry/placement";
import { distributeItems } from "@/lib/geometry/transform";
import { createDefaultProject } from "@/lib/plans/templates";
import { build3BhkFloor } from "@/lib/plans/plan3bhk";
import { vastuReport } from "@/lib/plans/vastu";
import { startAutosave } from "@/lib/storage/autosave";
import { loadProject, sanitizeProject } from "@/lib/storage/persistence";
import { usePlannerStore } from "@/lib/store/plannerStore";
import { gridStepPx, parseLengthToFt, setGridUnit, snapPx } from "@/lib/units";
import type { FloorPlan, Opening, Room } from "@/lib/types";

const ft = (n: number) => n * PX_PER_FT;
const floor = (p: Partial<FloorPlan> = {}): FloorPlan => ({ id: "f", name: "F", level: 0, rooms: [], walls: [], openings: [], furniture: [], measures: [], ...p });
const room = (id: string, x: number, y: number, w: number, h: number, extra: Partial<Room> = {}): Room => ({ id, type: "other", name: id, x, y, width: w, height: h, rotation: 0, ...extra });
const store = () => usePlannerStore.getState();

describe("units", () => {
  afterEach(() => setGridUnit("ft"));
  it("parses inches on their own", () => {
    expect(parseLengthToFt('78"', "ft")).toBeCloseTo(6.5);
    expect(parseLengthToFt("6 in", "ft")).toBeCloseTo(0.5);
    expect(parseLengthToFt("0 in", "ft")).toBeNull();
  });
  it("snaps to half a metre in metric mode", () => {
    setGridUnit("m");
    expect(gridStepPx()).toBeCloseTo(39.37, 1);
    expect(snapPx(gridStepPx() * 2.4, true)).toBeCloseTo(gridStepPx() * 2);
  });
});

describe("edge snapping", () => {
  it("lands on a wall and takes its direction", () => {
    const f = floor({ walls: [{ id: "w", x1: 0, y1: 0, x2: 0, y2: ft(10), thickness: 12 }] });
    const hit = snapToEdge(10, ft(4), f);
    expect(hit).toMatchObject({ x: 0, y: ft(4), rotation: 90, snapped: true });
  });
  it("follows a rotated room's edge", () => {
    const f = floor({ rooms: [room("r", 0, 0, 200, 100, { rotation: 90 })] });
    // rotated 90deg about (100,50): top edge becomes the right side, x = 100 + 50 = 150
    const hit = snapToEdge(148, 50, f);
    expect(hit.snapped).toBe(true);
    expect(hit.x).toBeCloseTo(150);
    expect(hit.rotation).toBeCloseTo(90);
  });
  it("leaves a far point alone", () => {
    expect(snapToEdge(500, 500, floor({ rooms: [room("r", 0, 0, 100, 100)] })).snapped).toBe(false);
  });
});

describe("distribute and guides", () => {
  it("spaces three items evenly", () => {
    const f = floor({ rooms: [room("a", 0, 0, 10, 10), room("b", 15, 0, 10, 10), room("c", 100, 0, 10, 10)] });
    const items = f.rooms.map((r) => ({ kind: "room" as const, id: r.id }));
    const out = distributeItems(f, items, "x");
    expect(out.rooms.map((r) => r.x)).toEqual([0, 50, 100]);
  });
  it("needs three items", () => {
    const f = floor({ rooms: [room("a", 0, 0, 10, 10), room("b", 15, 0, 10, 10)] });
    expect(distributeItems(f, f.rooms.map((r) => ({ kind: "room" as const, id: r.id })), "x")).toBe(f);
  });
  it("snaps a dragged box edge to another item's edge and reports the guide", () => {
    const f = floor({ rooms: [room("fixed", 100, 0, 50, 50), room("mover", 0, 200, 50, 50)] });
    const targets = guideTargets(f, [{ kind: "room", id: "mover" }]);
    const result = computeGuides({ x: 103, y: 200, width: 50, height: 50 }, targets, 6);
    expect(result.dx).toBe(-3);
    expect(result.guides.some((g) => g.axis === "x" && g.at === 100)).toBe(true);
  });
  it("does nothing outside the threshold", () => {
    const result = computeGuides({ x: 300, y: 300, width: 50, height: 50 }, [{ x: 100, y: 0, width: 50, height: 50 }], 6);
    expect([result.dx, result.dy, result.guides.length]).toEqual([0, 0, 0]);
  });
});

describe("locking and layers", () => {
  beforeEach(() => {
    const project = createDefaultProject();
    project.floors[0].rooms = [room("r", 0, 0, 100, 100)];
    usePlannerStore.setState({ project, selection: [{ kind: "room", id: "r" }], historyPast: [], historyFuture: [] });
  });
  it("blocks move, rotate and delete while locked, then allows them", () => {
    store().toggleLockSelection();
    store().moveSelection(50, 50);
    store().rotateSelection(90);
    store().deleteSelection();
    const r = store().activeFloor().rooms[0];
    expect([r.x, r.rotation, r.locked]).toEqual([0, 0, true]);
    store().toggleLockSelection();
    store().moveSelection(50, 0);
    expect(store().activeFloor().rooms[0].x).toBe(50);
  });
  it("toggles a layer and keeps the data", () => {
    store().toggleLayer("furniture");
    expect(store().project.layers.furniture).toBe(false);
    expect(store().project.layers.openings).toBe(true);
  });
  it("sanitizes layers and locked flags from stored data", () => {
    const p = sanitizeProject({ layers: { furniture: "no", measures: false }, floors: [{ id: "f", rooms: [{ id: "r", locked: true }] }] });
    expect(p.layers).toEqual({ furniture: true, openings: true, measures: false, dimensions: true, wiring: true, structure: false, below: true });
    expect(p.floors[0].rooms[0].locked).toBe(true);
  });
  it("makes floor renames undoable", () => {
    const id = store().project.activeFloorId;
    store().renameFloor(id, "Terrace");
    store().undo();
    expect(store().project.floors[0].name).toBe("Ground Floor");
  });
});

describe("vastu report", () => {
  it("scores rooms against their ideal side", () => {
    // kitchen far south-east of the centre, pooja far south-west
    const f = floor({
      rooms: [
        room("c", 0, 0, 100, 100, { type: "living" }),
        room("k", 300, 300, 100, 100, { type: "kitchen", name: "Kitchen" }),
        room("p", -300, 300, 100, 100, { type: "pooja", name: "Pooja" }),
      ],
    });
    const report = vastuReport(f, 0);
    const byName = Object.fromEntries(report.findings.map((x) => [x.roomName, x]));
    expect(byName.Kitchen).toMatchObject({ direction: "SE", ok: true });
    expect(byName.Pooja).toMatchObject({ direction: "SW", ok: false });
    expect(report.score).toBe(Math.round((report.findings.filter((x) => x.ok).length / report.findings.length) * 100));
  });
  it("reports null when nothing can be checked", () => {
    expect(vastuReport(floor({ rooms: [room("x", 0, 0, 10, 10)] }), 0).score).toBeNull();
  });
  it("checks the entrance gate", () => {
    const gate: Opening = { id: "g", type: "door", style: "main-gate", x: 150, y: -400, width: 50, rotation: 0 };
    const r = vastuReport(floor({ rooms: [room("a", 0, 0, 400, 400)], openings: [gate] }), 0);
    expect(r.entrance).toMatchObject({ direction: "N", ok: true });
  });
});

describe("exports", () => {
  const sample = build3BhkFloor(createDefaultProject().floors[0]);
  it("builds a schedule with totals", () => {
    const s = floorSchedule(sample);
    expect(s.rows).toHaveLength(sample.rooms.length);
    expect(s.totalSqFt).toBeCloseTo(s.rows.reduce((n, r) => n + r.areaSqFt, 0));
    expect(s.doors + s.windows).toBe(sample.openings.length);
  });
  it("escapes CSV cells", () => {
    const p = createDefaultProject();
    p.floors[0].rooms = [room("r", 0, 0, ft(10), ft(10), { name: 'Bed, "Master"' })];
    expect(scheduleCsv(p)).toContain('"Bed, ""Master"""');
  });
  it("writes a well-formed DXF", () => {
    const dxf = floorToDxf(sample);
    expect(dxf.startsWith("0\nSECTION")).toBe(true);
    expect(dxf.trimEnd().endsWith("EOF")).toBe(true);
    expect(dxf).toContain("ROOMS");
    expect(dxf.split("\n").length % 2).toBe(0); // group-code/value pairs
  });
  it("round-trips a share link", async () => {
    const project = createDefaultProject();
    project.name = "Shared ✓";
    project.floors[0] = sample;
    const hash = await encodeShareFragment(project);
    expect(hasShareFragment(hash)).toBe(true);
    const back = await decodeShareFragment(hash);
    expect(back.name).toBe("Shared ✓");
    expect(back.floors[0].rooms).toHaveLength(sample.rooms.length);
  });
  it("rejects a damaged share link", async () => {
    await expect(decodeShareFragment("#plan=not-valid!!")).rejects.toThrow();
    await expect(decodeShareFragment("#other")).rejects.toThrow();
  });
});

describe("autosave", () => {
  let backing: Record<string, string>;
  beforeEach(() => {
    vi.useFakeTimers();
    backing = {};
    vi.stubGlobal("window", { addEventListener: vi.fn(), removeEventListener: vi.fn(), localStorage: undefined });
    vi.stubGlobal("document", { addEventListener: vi.fn(), removeEventListener: vi.fn(), visibilityState: "visible" });
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => backing[k] ?? null,
      setItem: (k: string, v: string) => {
        backing[k] = v;
      },
      removeItem: (k: string) => delete backing[k],
    });
    usePlannerStore.setState({ project: createDefaultProject(), hydrated: true, saveError: null });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("coalesces a burst of edits into one write after the debounce", () => {
    const stop = startAutosave();
    const writes = vi.spyOn(localStorage, "setItem");
    store().setProjectName("A");
    store().setProjectName("AB");
    store().setProjectName("ABC");
    expect(writes).not.toHaveBeenCalled();
    vi.advanceTimersByTime(500);
    // one write for the plans map and one for the active id
    expect(writes).toHaveBeenCalledTimes(2);
    expect(loadProject().name).toBe("ABC");
    stop();
  });

  it("flushes pending edits when stopped", () => {
    const stop = startAutosave();
    store().setProjectName("Flushed");
    stop();
    expect(loadProject().name).toBe("Flushed");
  });

  it("reports a storage failure and recovers", () => {
    const stop = startAutosave();
    vi.spyOn(localStorage, "setItem").mockImplementationOnce(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    store().setProjectName("X");
    vi.advanceTimersByTime(500);
    expect(store().saveError).toMatch(/full/i);
    store().setProjectName("Y");
    vi.advanceTimersByTime(500);
    expect(store().saveError).toBeNull();
    stop();
  });
});
