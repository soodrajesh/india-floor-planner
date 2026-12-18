import { describe, expect, it } from "vitest";
import { PX_PER_FT } from "@/lib/constants";
import { rotatePoint } from "@/lib/geometry/transform";
import { applyDetection, detectSpaces, inferRoomType } from "@/lib/plans/spaces";
import { INDIAN_TEMPLATES, applyTemplateToProject, createDefaultProject } from "@/lib/plans/templates";
import type { FloorPlan, FurniturePiece, Wall } from "@/lib/types";

const ft = (n: number) => n * PX_PER_FT;
const floor = (walls: Wall[], furniture: FurniturePiece[] = [], rooms: FloorPlan["rooms"] = []): FloorPlan => ({ id: "f", name: "F", level: 0, rooms, walls, openings: [], furniture, measures: [] });
const box = (x: number, y: number, w: number, h: number, deg = 0, id = 0): Wall[] => {
  const c = { x: ft(x + w / 2), y: ft(y + h / 2) };
  const pts = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(([px, py]) => rotatePoint({ x: ft(px), y: ft(py) }, c, deg));
  return pts.map((p, i) => ({ id: `w${id}${i}`, x1: p.x, y1: p.y, x2: pts[(i + 1) % 4].x, y2: pts[(i + 1) % 4].y, thickness: 8 }));
};
const piece = (catalogId: string, x: number, y: number): FurniturePiece => ({ id: catalogId + x, catalogId, name: catalogId, x: ft(x), y: ft(y), width: ft(2), height: ft(2), rotation: 0 });

describe("inferRoomType", () => {
  it("uses the name first, then what is inside", () => {
    expect(inferRoomType("Master suite", [])).toBe("master-bedroom");
    expect(inferRoomType("", [piece("refrigerator", 0, 0), piece("range", 0, 0)])).toBe("kitchen");
    expect(inferRoomType("", [piece("toilet", 0, 0)])).toBe("bathroom");
    expect(inferRoomType("", [piece("bed-king", 0, 0)])).toBe("master-bedroom");
    expect(inferRoomType("", [piece("sofa-3", 0, 0), piece("tv-unit", 0, 0)])).toBe("living");
  });
  it("does not guess from nothing, a lone plant or wiring points", () => {
    expect(inferRoomType("", [])).toBeNull();
    expect(inferRoomType("", [piece("plant-small", 0, 0)])).toBeNull();
    expect(inferRoomType("", [piece("el-light", 0, 0), piece("el-fan", 0, 0)])).toBeNull();
  });
});

describe("detectSpaces", () => {
  it("finds a walled box, sizes it to the wall centres, and types it from the furniture", () => {
    const f = floor(box(0, 0, 12, 10), [piece("refrigerator", 1, 1), piece("range", 4, 1)]);
    const [s, ...rest] = detectSpaces(f);
    expect(rest).toHaveLength(0);
    expect(s.type).toBe("kitchen");
    expect(s.name).toBe("Kitchen");
    expect(s.width / PX_PER_FT).toBeCloseTo(12, 0);
    expect(s.height / PX_PER_FT).toBeCloseTo(10, 0);
  });
  it("finds neighbouring boxes that share a wall, as separate rooms", () => {
    const f = floor([...box(0, 0, 10, 10, 0, 1), ...box(10, 0, 8, 10, 0, 2)]);
    expect(detectSpaces(f)).toHaveLength(2);
  });
  it("works for a plan turned at any angle", () => {
    for (const deg of [0, 30, 90, 137, 295]) {
      const spaces = detectSpaces(floor(box(5, 5, 14, 11, deg)));
      expect(spaces, `${deg}°`).toHaveLength(1);
      expect(Math.abs((spaces[0].width * spaces[0].height) / PX_PER_FT ** 2 - 154), `${deg}°`).toBeLessThan(25);
    }
  });
  it("ignores open wall runs, tiny cupboards and areas that are already rooms", () => {
    expect(detectSpaces(floor(box(0, 0, 12, 10).slice(0, 3)))).toHaveLength(0);
    expect(detectSpaces(floor(box(0, 0, 2, 2)))).toHaveLength(0);
    const existing = { id: "r", type: "bedroom" as const, name: "Bedroom", x: 0, y: 0, width: ft(12), height: ft(10), rotation: 0 };
    expect(detectSpaces(floor(box(0, 0, 12, 10), [], [existing]))).toHaveLength(0);
  });
  it("finds nothing new on any built-in template, and a second run changes nothing", () => {
    for (const t of INDIAN_TEMPLATES) {
      const p = applyTemplateToProject(createDefaultProject(), t.id);
      for (const fl of p.floors) expect(detectSpaces(fl).length, t.name).toBe(0);
    }
    const once = applyDetection(floor(box(0, 0, 12, 10), [piece("bed-queen", 2, 2), piece("wardrobe", 8, 1)]));
    expect(once.added).toBe(1);
    expect(once.floor.rooms[0].type).toBe("bedroom");
    expect(applyDetection(once.floor).added).toBe(0);
  });
  it("types untyped rooms from their contents", () => {
    const r = { id: "r", type: "other" as const, name: "Room", x: 0, y: 0, width: ft(10), height: ft(10), rotation: 0 };
    const out = applyDetection(floor([], [piece("toilet", 2, 2), piece("vanity", 5, 2)], [r]));
    expect(out.retyped).toBe(1);
    expect(out.floor.rooms[0].type).toBe("bathroom");
  });
});
