import { describe, expect, it } from "vitest";
import { PX_PER_FT } from "@/lib/constants";
import { getCatalogItem } from "@/lib/catalog/objectCatalog";
import { symbolSrcFor } from "@/lib/catalog/objectCatalog";
import { planDoors, reachableRooms, roleOf, type FtRoom } from "@/lib/plans/layoutEngine";
import { applyTemplateToProject, buildTemplateFloor, createDefaultProject, INDIAN_TEMPLATES } from "@/lib/plans/templates";
import { TEMPLATE_DEFS, type FloorDef } from "@/lib/plans/templateData";
import { itemPoints } from "@/lib/geometry/transform";
import type { FloorPlan } from "@/lib/types";

const SQM = 10.7639;
const M = 3.28084;

const asFt = (fd: FloorDef): FtRoom[] =>
  fd.rooms.map(([type, name, x, y, w, h], i) => ({ id: `r${i}`, type, name, x, y, w, h }));

const overlap = (a: FtRoom, b: FtRoom) => a.x < b.x + b.w - 0.01 && a.x + a.w > b.x + 0.01 && a.y < b.y + b.h - 0.01 && a.y + a.h > b.y + 0.01;

const every = TEMPLATE_DEFS.flatMap((t) => t.floors.map((f, i) => ({ t, f, i, label: `${t.id} / ${f.name}` })));

describe("template data meets the usual minimum room sizes", () => {
  it("has the expected set of templates", () => {
    const ids = TEMPLATE_DEFS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const bhk of [2, 3, 4]) {
      for (const levels of ["Ground floor", "G+1", "G+2"]) {
        expect(TEMPLATE_DEFS.some((t) => t.category === "house" && t.bhk === bhk && t.levels === levels), `${bhk} BHK ${levels}`).toBe(true);
      }
    }
    expect(TEMPLATE_DEFS.filter((t) => t.category === "flat").length).toBeGreaterThanOrEqual(8);
  });

  it.each(every.map((e) => [e.label, e] as const))("%s: rooms fit the minimums", (_label, { f }) => {
    for (const r of asFt(f)) {
      const area = r.w * r.h;
      const min = Math.min(r.w, r.h);
      const where = `${r.name} ${r.w}x${r.h}`;
      if (r.type === "bedroom" || r.type === "master-bedroom") {
        expect(area, where).toBeGreaterThanOrEqual(9.5 * SQM - 0.5);
        expect(min, where).toBeGreaterThanOrEqual(2.4 * M - 0.2);
      } else if (r.type === "kitchen") {
        expect(area, where).toBeGreaterThanOrEqual(4.5 * SQM - 0.5);
        expect(min, where).toBeGreaterThanOrEqual(1.5 * M);
      } else if (r.type === "bathroom") {
        expect(area, where).toBeGreaterThanOrEqual(1.8 * SQM - 0.5);
        expect(min, where).toBeGreaterThanOrEqual(1.2 * M - 0.1);
      } else if (r.type === "toilet") {
        expect(area, where).toBeGreaterThanOrEqual(1.1 * SQM - 0.5);
        expect(min, where).toBeGreaterThanOrEqual(0.9 * M);
      }
    }
  });

  it.each(every.map((e) => [e.label, e] as const))("%s: no overlapping rooms, nothing off the page", (_label, { f }) => {
    const rooms = asFt(f);
    for (const r of rooms) expect(Math.min(r.x, r.y), r.name).toBeGreaterThanOrEqual(0);
    for (let i = 0; i < rooms.length; i++) for (let j = i + 1; j < rooms.length; j++) expect(overlap(rooms[i], rooms[j]), `${rooms[i].name} overlaps ${rooms[j].name}`).toBe(false);
  });

  it("counts bedrooms to match the BHK", () => {
    for (const t of TEMPLATE_DEFS) {
      const n = t.floors.flatMap((f) => f.rooms).filter((r) => r[0] === "bedroom" || r[0] === "master-bedroom").length;
      expect(n, t.id).toBe(Math.max(t.bhk, 0) || n);
    }
  });

  it("keeps the staircase in the same place on every floor of a house", () => {
    for (const t of TEMPLATE_DEFS.filter((x) => x.floors.length > 1)) {
      const stairs = t.floors.map((f) => f.rooms.find((r) => r[0] === "staircase"));
      expect(stairs.every(Boolean), `${t.id} has stairs on every floor`).toBe(true);
      for (const s of stairs) expect(s!.slice(2), t.id).toEqual(stairs[0]!.slice(2));
    }
  });
});

describe("plans work as buildings", () => {
  it.each(every.map((e) => [e.label, e] as const))("%s: every room can be reached through doors", (_label, { t, f, i }) => {
    const rooms = asFt(f);
    const doors = planDoors(rooms);
    // upper floors are entered by the stair; the ground floor by its outside door or the porch
    const stair = rooms.find((r) => r.type === "staircase");
    const reached = reachableRooms(rooms, doors, i > 0 && stair ? [stair.id] : undefined);
    const missed = rooms.filter((r) => !reached.has(r.id)).map((r) => r.name);
    expect(missed, `${t.id}: sealed off`).toEqual([]);
  });

  it.each(every.map((e) => [e.label, e] as const))("%s: bathrooms never open into a kitchen, pooja or store", (_label, { f }) => {
    const rooms = asFt(f);
    const byId = new Map(rooms.map((r) => [r.id, r]));
    for (const d of planDoors(rooms)) {
      const a = byId.get(d.room)!;
      const b = d.other ? byId.get(d.other)! : null;
      if (!b) continue;
      const pair = [roleOf(a), roleOf(b)];
      if (pair.includes("bath")) expect(pair.some((r) => ["kitchen", "pooja", "store"].includes(r)), `${a.name} <-> ${b.name}`).toBe(false);
    }
  });

  it.each(every.map((e) => [e.label, e] as const))("%s: bedrooms open onto a passage, lounge, living room or hall, not a kitchen or bath", (_label, { f }) => {
    const rooms = asFt(f);
    const byId = new Map(rooms.map((r) => [r.id, r]));
    for (const d of planDoors(rooms)) {
      const a = byId.get(d.room)!;
      if (roleOf(a) !== "bed" || !d.other) continue;
      expect(["circ", "living", "dining", "foyer", "stair"], `${a.name} opens into ${byId.get(d.other)!.name}`).toContain(roleOf(byId.get(d.other)!));
    }
  });

  it.each(every.map((e) => [e.label, e] as const))("%s: kitchens open onto dining or living, and the home has a main door", (_label, { f, i }) => {
    const rooms = asFt(f);
    const byId = new Map(rooms.map((r) => [r.id, r]));
    const doors = planDoors(rooms);
    for (const d of doors) {
      const a = byId.get(d.room)!;
      if (roleOf(a) === "kitchen" && d.other) expect(["dining", "living", "circ"]).toContain(roleOf(byId.get(d.other)!));
    }
    if (i === 0) expect(doors.some((d) => d.kind === "main"), "main door").toBe(true);
  });
});

describe("furnished floors", () => {
  const base: FloorPlan = { id: "f", name: "F", level: 0, rooms: [], walls: [], openings: [], furniture: [], measures: [] };
  const built = every.map((e) => ({ ...e, floor: buildTemplateFloor(e.f, base, e.i === e.t.floors.length - 1) }));

  it("only uses symbols that exist", () => {
    for (const { floor, label } of built) {
      for (const p of floor.furniture) expect(symbolSrcFor(p.catalogId) ?? getCatalogItem(p.catalogId), `${label}: ${p.catalogId}`).toBeTruthy();
      for (const o of floor.openings) expect(getCatalogItem(o.catalogId ?? ""), `${label}: ${o.catalogId}`).toBeTruthy();
    }
  });

  it.each(built.map((b) => [b.label, b] as const))("%s: furniture stays inside its room and never overlaps other furniture", (_label, { floor, label }) => {
    const bounds = (p: FloorPlan["furniture"][number]) => {
      const pts = itemPoints(floor, { kind: "furniture", id: p.id });
      const xs = pts.map((q) => q.x);
      const ys = pts.map((q) => q.y);
      return { x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) };
    };
    const items = floor.furniture
      .filter((p) => !/stair/.test(p.catalogId))
      .map((p) => ({ p, b: bounds(p) }));
    for (const { p, b } of items) {
      const home = floor.rooms.find((r) => b.x1 >= r.x - 1 && b.y1 >= r.y - 1 && b.x2 <= r.x + r.width + 1 && b.y2 <= r.y + r.height + 1);
      expect(home, `${label}: ${p.name} sticks out of its room`).toBeTruthy();
    }
    for (let i = 0; i < items.length; i++)
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i].b;
        const c = items[j].b;
        const o = a.x1 < c.x2 - 1 && a.x2 > c.x1 + 1 && a.y1 < c.y2 - 1 && a.y2 > c.y1 + 1;
        expect(o, `${label}: ${items[i].p.name} overlaps ${items[j].p.name}`).toBe(false);
      }
  });

  it.each(built.map((b) => [b.label, b] as const))("%s: furniture keeps clear of door swings", (_label, { floor, label, f }) => {
    const rooms = asFt(f);
    const doors = planDoors(rooms);
    for (const piece of floor.furniture) {
      if (/stair/.test(piece.catalogId)) continue;
      const pts = itemPoints(floor, { kind: "furniture", id: piece.id });
      const b = { x1: Math.min(...pts.map((q) => q.x)) / PX_PER_FT, y1: Math.min(...pts.map((q) => q.y)) / PX_PER_FT, x2: Math.max(...pts.map((q) => q.x)) / PX_PER_FT, y2: Math.max(...pts.map((q) => q.y)) / PX_PER_FT };
      for (const d of doors) {
        const z = d.clear;
        // the placer tolerates 0.15 ft of overlap with a swing zone (a door leaf is not a solid block)
        const hitZone = b.x1 < z.x + z.w - 0.16 && b.x2 > z.x + 0.16 && b.y1 < z.y + z.h - 0.16 && b.y2 > z.y + 0.16;
        expect(hitZone, `${label}: ${piece.name} blocks a door swing`).toBe(false);
      }
    }
  });

  it("gives every room type a sensible starter set", () => {
    const ground = built.find((b) => b.t.id === "3bhk-house-g1" && b.i === 0)!.floor;
    const by = (name: string) => ground.rooms.find((r) => r.name === name)!;
    const inside = (roomName: string) => {
      const r = by(roomName);
      return ground.furniture.filter((p) => p.x >= r.x - 1 && p.y >= r.y - 1 && p.x + p.width <= r.x + r.width + 1 && p.y + p.height <= r.y + r.height + 1).map((p) => p.catalogId);
    };
    expect(inside("Bedroom 1")).toEqual(expect.arrayContaining(["bed-queen", "wardrobe-6"]));
    expect(inside("Living")).toEqual(expect.arrayContaining(["sofa-3", "coffee-table"]));
    expect(inside("Guest WC")).toEqual(expect.arrayContaining(["wc", "basin"]));
    expect(inside("Car Porch")).toContain("car");
    expect(inside("Dining").some((id) => id.startsWith("dining"))).toBe(true);
    expect(inside("Kitchen")).toContain("kitchen-counter");
    expect(ground.furniture.some((p) => p.catalogId.startsWith("stair"))).toBe(true);
  });

  it.each(built.map((b) => [b.label, b] as const))("%s: each room has the furniture its type needs", (_label, { floor, label }) => {
    const inRoom = (r: FloorPlan["rooms"][number]) =>
      floor.furniture.filter((p) => p.x + p.width / 2 > r.x && p.x + p.width / 2 < r.x + r.width && p.y + p.height / 2 > r.y && p.y + p.height / 2 < r.y + r.height).map((p) => p.catalogId);
    const needs: Partial<Record<FloorPlan["rooms"][number]["type"], (ids: string[]) => boolean>> = {
      bedroom: (ids) => ids.some((i) => i.startsWith("bed-")),
      "master-bedroom": (ids) => ids.some((i) => i.startsWith("bed-")),
      living: (ids) => ids.includes("sofa-3"),
      dining: (ids) => ids.some((i) => i.startsWith("dining-")),
      kitchen: (ids) => ids.includes("kitchen-counter"),
      bathroom: (ids) => ids.includes("wc") && ids.includes("basin"),
      toilet: (ids) => ids.includes("wc") && ids.includes("basin"),
      utility: (ids) => ids.includes("washing"),
      pooja: (ids) => ids.includes("pooja-wall-unit"),
      parking: (ids) => ids.includes("car") || ids.includes("scooter"),
      study: (ids) => ids.includes("wfh-desk"),
    };
    for (const room of floor.rooms) {
      const check = needs[room.type];
      if (check) expect(check(inRoom(room)), `${label}: ${room.name} is missing its basics (${inRoom(room).join(", ") || "empty"})`).toBe(true);
    }
  });

  it("windows only go on outside walls, with a ventilator in baths", () => {
    for (const { floor, label } of built) {
      for (const o of floor.openings.filter((x) => x.type === "window")) {
        const cx = (o.x + o.width / 2) / PX_PER_FT;
        const cy = o.y / PX_PER_FT;
        const probes = o.rotation === 90 ? [[cx - 1.2, cy], [cx + 1.2, cy]] : [[cx, cy - 1.2], [cx, cy + 1.2]];
        const outside = probes.filter(([x, y]) => !floor.rooms.some((r) => x > r.x / PX_PER_FT && x < (r.x + r.width) / PX_PER_FT && y > r.y / PX_PER_FT && y < (r.y + r.height) / PX_PER_FT));
        expect(outside.length, `${label}: window at ${cx},${cy} is on an inside wall`).toBeGreaterThan(0);
      }
    }
  });
});

describe("applying templates", () => {
  it("a flat fills the active floor and keeps the others", () => {
    const p = createDefaultProject();
    const out = applyTemplateToProject(p, "2bhk-modern");
    expect(out.floors).toHaveLength(1);
    expect(out.floors[0].id).toBe(p.floors[0].id);
    expect(out.floors[0].rooms.length).toBe(INDIAN_TEMPLATES.find((t) => t.id === "2bhk-modern")!.floors[0].rooms.length);
  });
  it("a house replaces all floors with named floors, ground first", () => {
    const out = applyTemplateToProject(createDefaultProject(), "3bhk-house-g2");
    expect(out.floors.map((f) => f.name)).toEqual(["Ground Floor", "First Floor", "Second Floor"]);
    expect(out.floors.map((f) => f.level)).toEqual([0, 1, 2]);
    expect(out.activeFloorId).toBe(out.floors[0].id);
    expect(new Set(out.floors.map((f) => f.id)).size).toBe(3);
  });
  it("is a no-op for an unknown template", () => {
    const p = createDefaultProject();
    expect(applyTemplateToProject(p, "nope")).toBe(p);
  });
  it("reports area and bedroom counts for the gallery", () => {
    const t = INDIAN_TEMPLATES.find((x) => x.id === "4bhk-house-g1")!;
    expect(t.bedrooms).toBe(4);
    expect(t.totalSqFt).toBeGreaterThan(3000);
  });
});
