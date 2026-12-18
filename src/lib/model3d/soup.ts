/** Triangle-soup helpers. Everything is in feet, Y up; plan x maps to X and plan y to Z. */

export type Role = "wall" | "slab" | "floor" | "glass" | "door" | "rail" | "roof" | "gable" | "parapet" | "post" | "object" | "overlay" | "column" | "beam";

export interface Surface {
  role: Role;
  color: string;
  opacity: number;
  /** Three floats per vertex, three vertices per triangle, no index. */
  positions: number[];
}

export interface Pt {
  x: number;
  y: number;
}

export class Soup {
  private readonly map = new Map<string, Surface>();

  add(role: Role, color: string, positions: number[], opacity = 1): void {
    if (!positions.length) return;
    const key = `${role}|${color}|${opacity}`;
    let surface = this.map.get(key);
    if (!surface) {
      surface = { role, color, opacity, positions: [] };
      this.map.set(key, surface);
    }
    for (const v of positions) surface.positions.push(v);
  }

  surfaces(): Surface[] {
    return [...this.map.values()];
  }
}

type V = [number, number, number];

export function tri(a: V, b: V, c: V): number[] {
  return [...a, ...b, ...c];
}

export function quad(a: V, b: V, c: V, d: V): number[] {
  return [...a, ...b, ...c, ...a, ...c, ...d];
}

/** A vertical prism: the plan quadrilateral `p` (four corners in order) lifted from y0 to y1. */
export function prism(p: Pt[], y0: number, y1: number): number[] {
  const b = p.map((q): V => [q.x, y0, q.y]);
  const t = p.map((q): V => [q.x, y1, q.y]);
  const out = [...quad(b[3], b[2], b[1], b[0]), ...quad(t[0], t[1], t[2], t[3])];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    out.push(...quad(b[i], b[j], t[j], t[i]));
  }
  return out;
}

/** An axis-aligned plan rectangle lifted to a prism. */
export function rectPrism(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number): number[] {
  return prism(
    [
      { x: x0, y: z0 },
      { x: x1, y: z0 },
      { x: x1, y: z1 },
      { x: x0, y: z1 },
    ],
    y0,
    y1,
  );
}
