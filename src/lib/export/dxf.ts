import { isWiringSymbol } from "@/lib/electrical/points";
import { pxToFt } from "@/lib/units";
import { itemPoints } from "@/lib/geometry/transform";
import type { FloorPlan } from "@/lib/types";

/**
 * Minimal ASCII DXF (R12) for CAD tools: rooms as closed polylines, walls and measure lines as lines,
 * openings as short lines. Units are feet; Y is flipped because the screen's Y runs downward.
 */
export function floorToDxf(floor: FloorPlan): string {
  const out: string[] = ["0", "SECTION", "2", "HEADER", "9", "$INSUNITS", "70", "2", "0", "ENDSEC", "0", "SECTION", "2", "ENTITIES"];
  const f = (n: number) => pxToFt(n).toFixed(4);
  const line = (layer: string, x1: number, y1: number, x2: number, y2: number) =>
    out.push("0", "LINE", "8", layer, "10", f(x1), "20", f(-y1), "30", "0", "11", f(x2), "21", f(-y2), "31", "0");
  for (const room of floor.rooms) {
    const pts = itemPoints(floor, { kind: "room", id: room.id });
    out.push("0", "POLYLINE", "8", "ROOMS", "66", "1", "70", "1");
    for (const p of pts) out.push("0", "VERTEX", "8", "ROOMS", "10", f(p.x), "20", f(-p.y), "30", "0");
    out.push("0", "SEQEND", "8", "ROOMS");
    const cx = room.x + room.width / 2;
    const cy = room.y + room.height / 2;
    out.push("0", "TEXT", "8", "LABELS", "10", f(cx), "20", f(-cy), "30", "0", "40", "0.8", "1", room.name.replace(/[\r\n]/g, " "));
  }
  for (const w of floor.walls) line("WALLS", w.x1, w.y1, w.x2, w.y2);
  for (const m of floor.measures) line("DIMENSIONS", m.x1, m.y1, m.x2, m.y2);
  for (const o of floor.openings) {
    const [a, b] = itemPoints(floor, { kind: "opening", id: o.id });
    line(o.type === "door" ? "DOORS" : "WINDOWS", a.x, a.y, b.x, b.y);
  }
  for (const item of floor.furniture) {
    const pts = itemPoints(floor, { kind: "furniture", id: item.id });
    // Electrical points go on their own layer so a CAD user can switch them off or hand them to the electrician.
    const layer = isWiringSymbol(item.catalogId) ? "ELECTRICAL" : "FURNITURE";
    out.push("0", "POLYLINE", "8", layer, "66", "1", "70", "1");
    for (const p of pts) out.push("0", "VERTEX", "8", layer, "10", f(p.x), "20", f(-p.y), "30", "0");
    out.push("0", "SEQEND", "8", layer);
  }
  out.push("0", "ENDSEC", "0", "EOF");
  return out.join("\n");
}
