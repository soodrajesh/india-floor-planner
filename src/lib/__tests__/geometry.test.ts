import { describe, expect, it } from "vitest";
import { PX_PER_FT } from "@/lib/constants";
import { computeFitView, getFloorBounds } from "@/lib/geometry/fitView";
import { itemsInBox } from "@/lib/geometry/marquee";
import { resizeFromHandle } from "@/lib/geometry/resizeHandle";
import { resizeRoomJoined, resizeWallJoined } from "@/lib/geometry/joinedResize";
import { straightenFloor } from "@/lib/geometry/straighten";
import { nearestWallPoint, orthogonalWallEnd, rotateWallTo } from "@/lib/geometry/walls";
import { alignItems, allItems, rotateItems, selectionBounds } from "@/lib/geometry/transform";
import { snapDrawPoint } from "@/lib/geometry/snap";
import { planCentre, roomDirection } from "@/lib/plans/vastu";
import type { FloorPlan, Room, Wall } from "@/lib/types";

const ft = (n: number) => n * PX_PER_FT;

function floor(partial: Partial<FloorPlan> = {}): FloorPlan {
  return { id: "f", name: "F", level: 0, rooms: [], walls: [], openings: [], furniture: [], measures: [], ...partial };
}
const room = (id: string, x: number, y: number, w: number, h: number): Room => ({ id, type: "other", name: id, x, y, width: w, height: h, rotation: 0 });
const wall = (id: string, x1: number, y1: number, x2: number, y2: number): Wall => ({ id, x1, y1, x2, y2, thickness: 12 });

describe("walls", () => {
  it("locks a drawn wall to the dominant axis", () => {
    expect(orthogonalWallEnd(0, 0, ft(10), ft(2), true)).toEqual({ x: ft(10), y: 0 });
    expect(orthogonalWallEnd(0, 0, ft(1), ft(9), true)).toEqual({ x: 0, y: ft(9) });
  });
  it("snaps to the nearest endpoint within range only", () => {
    const walls = [wall("a", 0, 0, ft(10), 0)];
    expect(nearestWallPoint(ft(10) + 5, 4, walls)).toEqual({ x: ft(10), y: 0 });
    expect(nearestWallPoint(ft(5), ft(5), walls)).toEqual({ x: ft(5), y: ft(5) });
  });
  it("rotates a wall about its midpoint to an absolute angle", () => {
    const r = rotateWallTo(wall("a", 0, 0, 100, 0), 90);
    expect(r.x1).toBeCloseTo(50);
    expect(r.y1).toBeCloseTo(-50);
    expect(r.x2).toBeCloseTo(50);
    expect(r.y2).toBeCloseTo(50);
  });
});

describe("fit view", () => {
  it("falls back for an empty floor", () => {
    expect(getFloorBounds(floor()).width).toBe(800);
  });
  it("includes furniture and walls, not just rooms", () => {
    const b = getFloorBounds(
      floor({
        furniture: [{ id: "s", catalogId: "sofa", name: "Sofa", x: 500, y: 400, width: 100, height: 50, rotation: 0 }],
        walls: [wall("w", -20, -10, 10, 10)],
      }),
    );
    expect(b).toMatchObject({ minX: -20, minY: -10, maxX: 600, maxY: 450 });
  });
  it("never returns NaN or Infinity for a zero-size plan", () => {
    const view = computeFitView(floor({ rooms: [room("r", 10, 10, 0, 0)] }), 800, 600);
    expect(Number.isFinite(view.scale) && Number.isFinite(view.x) && Number.isFinite(view.y)).toBe(true);
  });
  it("centres the plan in the viewport", () => {
    const view = computeFitView(floor({ rooms: [room("r", 0, 0, 200, 100)] }), 1000, 600);
    expect(view.x).toBeCloseTo((1000 - 200 * view.scale) / 2);
  });
});

describe("marquee", () => {
  it("selects items it touches and ignores the rest", () => {
    const f = floor({ rooms: [room("in", 0, 0, 50, 50), room("out", 500, 500, 50, 50)], walls: [wall("w", 10, 10, 400, 10)] });
    const ids = itemsInBox(f, 20, 20, 10, 10).map((i) => i.id);
    expect(ids).toContain("in");
    expect(ids).not.toContain("out");
    expect(itemsInBox(f, 100, 0, 20, 20).map((i) => i.id)).toEqual(["w"]);
  });
});

describe("resizeFromHandle", () => {
  const box = { x: 100, y: 100, width: 100, height: 60, rotation: 0 };
  it("keeps the opposite edge fixed", () => {
    const next = resizeFromHandle(box, "e", { x: 260, y: 130 }, false);
    expect(next.x).toBe(100);
    expect(next.width).toBe(160);
  });
  it("never collapses below the minimum", () => {
    expect(resizeFromHandle(box, "e", { x: 0, y: 130 }, false).width).toBeGreaterThanOrEqual(12);
  });
  it("keeps proportion with shift", () => {
    const next = resizeFromHandle(box, "se", { x: 300, y: 150 }, true);
    expect(next.width / next.height).toBeCloseTo(100 / 60);
  });
});

describe("joined resize", () => {
  it("drags a wall on the edge of a room along with the room's new size", () => {
    const f = floor({ rooms: [room("r", 0, 0, ft(10), ft(10))], walls: [wall("w", ft(10), 0, ft(10), ft(10))] });
    const next = resizeRoomJoined(f, "r", "width", ft(14));
    expect(next.rooms[0].width).toBe(ft(14));
    expect(next.walls[0].x1).toBeCloseTo(ft(12));
  });
  it("lengthens a wall from its start", () => {
    const f = floor({ walls: [wall("w", 0, 0, ft(10), 0)] });
    const next = resizeWallJoined(f, "w", ft(15));
    expect(next.walls[0].x2).toBeCloseTo(ft(15));
    expect(next.walls[0].x1).toBe(0);
  });
});

describe("straighten", () => {
  it("flattens a slightly crooked wall onto the grid", () => {
    const next = straightenFloor(floor({ walls: [wall("w", 3, 2, ft(10) + 4, 9)] }));
    expect(next.walls[0].y1).toBe(next.walls[0].y2);
    expect(next.walls[0].x1 % PX_PER_FT).toBe(0);
  });
});

describe("vastu direction", () => {
  const rooms = [room("w", 0, 0, 100, 100), room("e", 300, 0, 100, 100), room("n", 150, -200, 100, 100), room("s", 150, 200, 100, 100)];
  const centre = planCentre(rooms);
  it("is relative to the plan centre, not the page origin", () => {
    expect(roomDirection(rooms[1], centre, 0)).toBe("E");
    expect(roomDirection(rooms[0], centre, 0)).toBe("W");
    expect(roomDirection(rooms[2], centre, 0)).toBe("N");
    expect(roomDirection(rooms[3], centre, 0)).toBe("S");
  });
  it("follows the north angle", () => {
    // north points to screen-right, so the room on the right is north
    expect(roomDirection(rooms[1], centre, 90)).toBe("N");
  });
  it("returns null for a room at the centre", () => {
    expect(roomDirection(room("c", centre.x - 5, centre.y - 5, 10, 10), centre, 0)).toBeNull();
  });
});

describe("group transforms", () => {
  const a = { ...room("a", 0, 0, 100, 50), rotation: 0 };
  const b = { ...room("b", 200, 0, 100, 50), rotation: 0 };
  const f = floor({ rooms: [a, b] });
  const both = [{ kind: "room" as const, id: "a" }, { kind: "room" as const, id: "b" }];

  it("bounds cover rotated corners", () => {
    const r = { ...room("r", 0, 0, 100, 50), rotation: 90 };
    const bounds = selectionBounds(floor({ rooms: [r] }), [{ kind: "room", id: "r" }])!;
    expect(bounds.width).toBeCloseTo(50);
    expect(bounds.height).toBeCloseTo(100);
  });

  it("rotates a group rigidly about its centre", () => {
    const next = rotateItems(f, both, 180);
    // centre of the group is (150, 25); a and b swap places
    expect(next.rooms[0].x).toBeCloseTo(200);
    expect(next.rooms[1].x).toBeCloseTo(0);
    expect(next.rooms[0].rotation).toBe(180);
  });

  it("rotating by 360 degrees in two steps returns to the start", () => {
    const back = rotateItems(rotateItems(f, both, 180), both, 180);
    expect(back.rooms[0].x).toBeCloseTo(0);
    expect(back.rooms[0].rotation).toBe(0);
  });

  it("rotates walls and openings with the group", () => {
    const g = floor({
      walls: [wall("w", 0, 0, 100, 0)],
      openings: [{ id: "o", type: "door", x: 25, y: 0, width: 50, rotation: 0 }],
    });
    const items = [{ kind: "wall" as const, id: "w" }, { kind: "opening" as const, id: "o" }];
    const next = rotateItems(g, items, 90);
    expect(next.walls[0].x1).toBeCloseTo(50);
    expect(next.walls[0].y1).toBeCloseTo(-50);
    expect(next.openings[0].rotation).toBe(90);
    expect(next.openings[0].x + 25).toBeCloseTo(50);
  });

  it("aligns items to the group edge", () => {
    const g = floor({ rooms: [room("a", 0, 0, 100, 50), room("b", 40, 90, 60, 50)] });
    const next = alignItems(g, both, "left");
    expect(next.rooms.map((r) => r.x)).toEqual([0, 0]);
    const mid = alignItems(g, both, "middle");
    expect(mid.rooms[0].y + 25).toBeCloseTo(mid.rooms[1].y + 25);
  });

  it("selects everything on a floor", () => {
    expect(allItems(f)).toHaveLength(2);
  });
});

describe("draw snapping", () => {
  const f = floor({ rooms: [room("r", 100, 100, 200, 100)] });
  it("locks onto a room corner within range", () => {
    expect(snapDrawPoint(105, 96, f, { grid: true, objects: true })).toEqual({ x: 100, y: 100 });
  });
  it("falls back to the grid, or to nothing", () => {
    expect(snapDrawPoint(ft(5) + 3, ft(5) - 4, floor(), { grid: true, objects: true })).toEqual({ x: ft(5), y: ft(5) });
    expect(snapDrawPoint(7, 9, floor(), { grid: false, objects: false })).toEqual({ x: 7, y: 9 });
  });
});
