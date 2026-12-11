import { beforeEach, describe, expect, it } from "vitest";
import { PX_PER_FT } from "@/lib/constants";
import { createDefaultProject } from "@/lib/plans/templates";
import { usePlannerStore } from "@/lib/store/plannerStore";

const store = () => usePlannerStore.getState();
const floor = () => store().activeFloor();

beforeEach(() => {
  usePlannerStore.setState({ project: createDefaultProject(), selection: [], historyPast: [], historyFuture: [], tool: "select", wallDraft: null });
});

function addRoom() {
  store().setTool("room");
  store().canvasClick(0, 0);
}

describe("undo and redo", () => {
  it("restores the floor and redoes it", () => {
    store().setPendingRoom("kitchen");
    addRoom();
    expect(floor().rooms).toHaveLength(1);
    store().undo();
    expect(floor().rooms).toHaveLength(0);
    store().redo();
    expect(floor().rooms).toHaveLength(1);
  });

  it("does not revert settings such as units", () => {
    store().setPendingRoom("kitchen");
    addRoom();
    store().setUnit("m");
    store().undo();
    expect(store().project.unit).toBe("m");
  });

  it("drops redo history after a new edit", () => {
    store().setPendingRoom("kitchen");
    addRoom();
    store().undo();
    addRoom();
    expect(store().historyFuture).toHaveLength(0);
  });

  it("caps history", () => {
    for (let i = 0; i < 80; i++) store().pushHistory();
    expect(store().historyPast.length).toBe(50);
  });

  it("undoes a nudge", () => {
    store().setPendingRoom("kitchen");
    addRoom();
    const before = floor().rooms[0].x;
    store().nudgeSelection(PX_PER_FT, 0, false, true);
    expect(floor().rooms[0].x).toBe(before + PX_PER_FT);
    store().undo();
    expect(floor().rooms[0].x).toBe(before);
  });

  it("coalesces a held-down nudge into one undo step", () => {
    store().setPendingRoom("kitchen");
    addRoom();
    const before = floor().rooms[0].x;
    store().nudgeSelection(PX_PER_FT, 0, false, true);
    store().nudgeSelection(PX_PER_FT, 0, false, false);
    store().nudgeSelection(PX_PER_FT, 0, false, false);
    store().undo();
    expect(floor().rooms[0].x).toBe(before);
  });
});

describe("selection editing", () => {
  it("deletes, copies and pastes with fresh ids", () => {
    store().setPendingRoom("study");
    addRoom();
    const original = floor().rooms[0];
    store().duplicateSelection();
    expect(floor().rooms).toHaveLength(2);
    expect(floor().rooms[1].id).not.toBe(original.id);
    expect(floor().rooms[1].name).toBe(`${original.name} copy`);
    store().deleteSelection();
    expect(floor().rooms).toHaveLength(1);
  });

  it("does not touch history when nothing is selected", () => {
    store().nudgeSelection(10, 10, false, true);
    store().deleteSelection();
    store().rotateSelection(90);
    expect(store().historyPast).toHaveLength(0);
  });

  it("rotates and wraps angles", () => {
    store().setPendingRoom("study");
    addRoom();
    store().rotateSelection(270);
    store().rotateSelection(180);
    expect(floor().rooms[0].rotation).toBe(90);
  });

  it("resizes a room from the typed size", () => {
    store().setPendingRoom("study");
    addRoom();
    store().setSelectionFeet("width", 20);
    expect(floor().rooms[0].width).toBe(20 * PX_PER_FT);
  });

  it("ignores non-positive sizes", () => {
    store().setPendingRoom("study");
    addRoom();
    const w = floor().rooms[0].width;
    store().setSelectionFeet("width", 0);
    store().setSelectionFeet("width", -4);
    expect(floor().rooms[0].width).toBe(w);
  });

  it("reorders to front and back", () => {
    store().setPendingRoom("study");
    addRoom();
    addRoom();
    const [a, b] = floor().rooms.map((r) => r.id);
    store().select({ kind: "room", id: b });
    store().orderSelection("back");
    expect(floor().rooms.map((r) => r.id)).toEqual([b, a]);
  });
});

describe("placement", () => {
  it("returns to select after one room, so the next click edits instead of adding", () => {
    store().setPendingRoom("living");
    addRoom();
    expect(store().tool).toBe("select");
    store().canvasClick(500, 500);
    expect(floor().rooms).toHaveLength(1);
  });

  it("returns to select after placing a door", () => {
    store().setTool("door");
    store().canvasClick(50, 50);
    expect(store().tool).toBe("select");
    expect(floor().openings).toHaveLength(1);
  });

  it("places a door through the door tool on the nearest room edge", () => {
    store().setPendingRoom("living");
    addRoom();
    const r = floor().rooms[0];
    store().setTool("door");
    store().canvasClick(r.x + r.width / 2, r.y + 4);
    expect(floor().openings).toHaveLength(1);
    expect(floor().openings[0].rotation).toBe(0);
    expect(floor().openings[0].y).toBe(r.y);
  });

  it("ignores unknown catalog ids", () => {
    store().placeCatalogAt(10, 10, "does-not-exist");
    expect(store().historyPast).toHaveLength(0);
  });

  it("measures between two clicks", () => {
    store().setTool("measure");
    store().canvasClick(0, 0);
    expect(store().measureDraft).not.toBeNull();
    store().canvasClick(PX_PER_FT * 5, 0);
    expect(floor().measures).toHaveLength(1);
    expect(store().measureDraft).toBeNull();
    expect(store().tool).toBe("select"); // single-shot: the new line can be edited at once
    expect(store().selection).toEqual([{ kind: "measure", id: floor().measures[0].id }]);
  });

  it("draws a wall with two clicks and rejects a zero-length one", () => {
    store().setTool("wall");
    store().canvasClick(0, 0);
    store().canvasClick(0, 1);
    expect(floor().walls).toHaveLength(0);
    store().armWall(0, 0);
    expect(store().finishWall(PX_PER_FT * 8, 0)).toBe(true);
    expect(floor().walls).toHaveLength(1);
  });
});

describe("floors", () => {
  it("names floors in the Indian convention", () => {
    store().addFloor();
    store().addFloor();
    expect(store().project.floors.map((f) => f.name)).toEqual(["Ground Floor", "First Floor", "Second Floor"]);
  });

  it("keeps the active floor when another one is removed", () => {
    store().addFloor();
    const [ground, first] = store().project.floors;
    store().removeFloor(ground.id);
    expect(store().project.activeFloorId).toBe(first.id);
  });

  it("falls back to a neighbour when the active floor is removed", () => {
    store().addFloor();
    const [ground, first] = store().project.floors;
    store().removeFloor(first.id);
    expect(store().project.activeFloorId).toBe(ground.id);
  });

  it("never removes the last floor", () => {
    store().removeFloor(store().project.floors[0].id);
    expect(store().project.floors).toHaveLength(1);
  });

  it("ignores unknown floor ids", () => {
    const active = store().project.activeFloorId;
    store().setActiveFloor("nope");
    expect(store().project.activeFloorId).toBe(active);
  });

  it("replaces a floor from a template, undoably", () => {
    store().applyTemplate("2bhk-standard");
    expect(floor().rooms.length).toBeGreaterThan(5);
    store().undo();
    expect(floor().rooms).toHaveLength(0);
  });
});

describe("project", () => {
  it("keeps the previous name when cleared", () => {
    store().setProjectName("   ");
    expect(store().project.name).toBe("My Home Plan");
  });
  it("normalises the north angle", () => {
    store().setNorthAngle(-90);
    expect(store().project.northAngle).toBe(270);
  });
  it("starts a clean session on replace", () => {
    store().pushHistory();
    store().replaceProject(createDefaultProject());
    expect(store().historyPast).toHaveLength(0);
  });
});

describe("measure", () => {
  it("measures press-drag-release style and snaps to a room corner", () => {
    store().setPendingRoom("living");
    addRoom();
    const r = floor().rooms[0];
    store().setTool("measure");
    store().armMeasure(r.x + 3, r.y + 2);
    expect(store().measureDraft).toEqual({ x1: r.x, y1: r.y });
    expect(store().finishMeasure(r.x + r.width + 4, r.y + 3, true)).toBe(true);
    const m = floor().measures[0];
    expect([m.x2, m.y2]).toEqual([r.x + r.width, r.y]);
  });

  it("does not create a second line from later clicks", () => {
    store().setTool("measure");
    store().canvasClick(0, 0);
    store().canvasClick(PX_PER_FT * 5, 0);
    store().canvasClick(PX_PER_FT * 9, PX_PER_FT * 9);
    store().canvasClick(PX_PER_FT * 12, PX_PER_FT * 9);
    expect(floor().measures).toHaveLength(1);
  });

  it("swallows exactly one trailing click after a drag-drawn measure", () => {
    store().setTool("measure");
    store().armMeasure(0, 0);
    store().finishMeasure(PX_PER_FT * 6, 0, true);
    expect(store().consumeDrawClick()).toBe(true);
    expect(store().consumeDrawClick()).toBe(false);
  });

  it("locks to an axis with shift and ignores a near-zero drag", () => {
    store().setTool("measure");
    store().armMeasure(0, 0);
    expect(store().finishMeasure(1, 1, true)).toBe(false);
    expect(store().measureDraft).not.toBeNull();
    expect(store().measureEnd(PX_PER_FT * 6, PX_PER_FT * 2, true)).toEqual({ x: PX_PER_FT * 6, y: 0 });
  });
});

describe("whole-plan operations", () => {
  it("selects everything on the floor", () => {
    store().setPendingRoom("study");
    addRoom();
    addRoom();
    store().selectAll();
    expect(store().selection).toHaveLength(2);
  });

  it("rotates a multi-selection as one group, undoably", () => {
    store().setPendingRoom("study");
    addRoom();
    store().setTool("room");
    store().canvasClick(PX_PER_FT * 30, 0);
    store().selectAll();
    const before = floor().rooms.map((r) => r.x);
    store().rotateSelection(180);
    expect(floor().rooms.map((r) => r.x)).not.toEqual(before);
    store().undo();
    expect(floor().rooms.map((r) => r.x)).toEqual(before);
  });

  it("turns the compass with the plan and restores it on undo", () => {
    store().setPendingRoom("study");
    addRoom();
    store().setNorthAngle(30);
    store().alignNorthUp();
    expect(store().project.northAngle).toBe(0);
    expect(floor().rooms[0].rotation).toBeCloseTo(330);
    store().undo();
    expect(store().project.northAngle).toBe(30);
    expect(floor().rooms[0].rotation).toBe(0);
    store().redo();
    expect(store().project.northAngle).toBe(0);
  });

  it("aligns only when two or more are selected", () => {
    store().setPendingRoom("study");
    addRoom();
    store().alignSelection("left");
    expect(store().historyPast).toHaveLength(1);
  });
});

describe("paste at a point", () => {
  it("centres the pasted group on the requested point", () => {
    store().setPendingRoom("study");
    addRoom();
    store().copySelection();
    store().pasteClipboard({ x: PX_PER_FT * 40, y: PX_PER_FT * 30 });
    const pasted = floor().rooms[1];
    // the origin snaps to the grid, so the centre lands within one grid step of the target
    expect(Math.abs(pasted.x + pasted.width / 2 - PX_PER_FT * 40)).toBeLessThanOrEqual(PX_PER_FT);
    expect(Math.abs(pasted.y + pasted.height / 2 - PX_PER_FT * 30)).toBeLessThanOrEqual(PX_PER_FT);
    expect(store().selection).toEqual([{ kind: "room", id: pasted.id }]);
  });

  it("keeps relative positions when pasting several items", () => {
    store().setPendingRoom("study");
    addRoom();
    store().setTool("room");
    store().canvasClick(PX_PER_FT * 20, 0);
    store().selectAll();
    const gap = floor().rooms[1].x - floor().rooms[0].x;
    store().copySelection();
    store().pasteClipboard({ x: 0, y: PX_PER_FT * 60 });
    expect(floor().rooms[3].x - floor().rooms[2].x).toBeCloseTo(gap);
  });

  it("offsets from the originals when no point is given", () => {
    store().setPendingRoom("study");
    addRoom();
    store().copySelection();
    store().pasteClipboard();
    expect(floor().rooms[1].x).toBe(floor().rooms[0].x + PX_PER_FT);
  });
});
