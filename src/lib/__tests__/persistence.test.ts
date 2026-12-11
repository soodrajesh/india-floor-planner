import { describe, expect, it } from "vitest";
import { exportProjectJson, importProjectJson, ProjectFormatError, sanitizeProject } from "@/lib/storage/persistence";
import { createDefaultProject } from "@/lib/plans/templates";
import { PROJECT_SCHEMA_VERSION } from "@/lib/types";

describe("sanitizeProject", () => {
  it("round-trips a valid project", () => {
    const project = createDefaultProject();
    const again = sanitizeProject(JSON.parse(exportProjectJson(project)));
    expect(again.id).toBe(project.id);
    expect(again.floors).toHaveLength(1);
    expect(again.schemaVersion).toBe(PROJECT_SCHEMA_VERSION);
  });

  it.each([null, 42, "x", [], {}, { floors: [] }, { floors: "nope" }])("rejects %j", (raw) => {
    expect(() => sanitizeProject(raw)).toThrow(ProjectFormatError);
  });

  it("rejects plans from a newer schema", () => {
    const raw = { ...createDefaultProject(), schemaVersion: PROJECT_SCHEMA_VERSION + 1 };
    expect(() => sanitizeProject(raw)).toThrow(/newer/);
  });

  it("repairs bad fields instead of crashing the canvas", () => {
    const raw = {
      unit: "furlongs",
      activeFloorId: "missing",
      floors: [
        {
          id: "f1",
          rooms: [
            { id: "r", type: "castle", x: "left", y: NaN, width: -5, height: 0, rotation: Infinity, fill: "url(javascript:1)" },
            "not an object",
            { id: "r", name: "dup" },
          ],
          walls: null,
          openings: [{ type: "gate" }],
        },
      ],
    };
    const project = sanitizeProject(raw);
    const floor = project.floors[0];
    expect(project.unit).toBe("ft");
    expect(project.activeFloorId).toBe("f1");
    expect(floor.rooms).toHaveLength(2);
    const [bad, dup] = floor.rooms;
    expect(bad).toMatchObject({ type: "other", x: 0, y: 0, rotation: 0 });
    expect(bad.width).toBeGreaterThan(0);
    expect(bad.height).toBeGreaterThan(0);
    expect(bad.fill).toBeUndefined();
    expect(dup.id).not.toBe(bad.id);
    expect(floor.walls).toEqual([]);
    expect(floor.openings[0]).toMatchObject({ type: "door", style: "single" });
  });

  it("gives duplicate floor ids distinct ids", () => {
    const f = { id: "same", rooms: [] };
    const project = sanitizeProject({ floors: [f, f] });
    expect(new Set(project.floors.map((x) => x.id)).size).toBe(2);
  });
});

describe("importProjectJson", () => {
  it("assigns a fresh id so an import never overwrites a stored plan", () => {
    const project = createDefaultProject();
    expect(importProjectJson(exportProjectJson(project)).id).not.toBe(project.id);
  });
  it("reports bad JSON as a format error", () => {
    expect(() => importProjectJson("{nope")).toThrow(ProjectFormatError);
  });
});
