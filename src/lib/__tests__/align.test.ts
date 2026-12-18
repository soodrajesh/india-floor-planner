import { describe, expect, it } from "vitest";
import { PX_PER_FT } from "@/lib/constants";
import { alignFloors, floorOrigin, floorShifts } from "@/lib/plans/align";
import { applyTemplateToProject, createDefaultProject } from "@/lib/plans/templates";
import type { FloorPlan } from "@/lib/types";

const move = (f: FloorPlan, dx: number, dy: number): FloorPlan => ({
  ...f,
  rooms: f.rooms.map((r) => ({ ...r, x: r.x + dx, y: r.y + dy })),
  furniture: f.furniture.map((r) => ({ ...r, x: r.x + dx, y: r.y + dy })),
  openings: f.openings.map((r) => ({ ...r, x: r.x + dx, y: r.y + dy })),
  walls: f.walls.map((w) => ({ ...w, x1: w.x1 + dx, y1: w.y1 + dy, x2: w.x2 + dx, y2: w.y2 + dy })),
});

describe("alignFloors", () => {
  const p = applyTemplateToProject(createDefaultProject(), "3bhk-row-g2");
  it("does nothing when floors already line up", () => {
    const { moved } = alignFloors(p.floors, p.floors[0].id);
    expect(moved).toBe(0);
  });
  it("moves a floor drawn elsewhere back onto the reference, with its contents", () => {
    const shifted = [p.floors[0], move(p.floors[1], 30 * PX_PER_FT, -12 * PX_PER_FT), ...p.floors.slice(2)];
    expect(floorShifts(shifted, shifted[0].id).size).toBe(1);
    const { floors, moved } = alignFloors(shifted, shifted[0].id);
    expect(moved).toBe(1);
    expect(floorOrigin(floors[1])).toEqual(floorOrigin(p.floors[1]));
    expect(floors[1].furniture[0].x).toBe(p.floors[1].furniture[0].x);
  });
});
