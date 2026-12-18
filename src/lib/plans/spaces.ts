import { PX_PER_FT, ROOM_PRESETS } from "@/lib/constants";
import { pointInRoom } from "@/lib/electrical/inventory";
import { rotatePoint } from "@/lib/geometry/transform";
import { CELL, decompose, makeFrame, toWorldFt, type Frame } from "@/lib/model3d/footprint";
import { newId } from "@/lib/id";
import type { FloorPlan, FurniturePiece, Room, RoomType } from "@/lib/types";

/**
 * Plans are often drawn as loose walls with furniture dropped inside, so nothing says "this is the kitchen". These helpers
 * find the enclosed spaces and decide what each one is, from its name and from what is in it. Every other feature
 * (wiring, 3D, the schedule) then works from real rooms.
 */

const NAME_RULES: Array<[RegExp, RoomType]> = [
  [/master|primary/i, "master-bedroom"],
  [/bed ?room|^bed\b|guest|kids?\b|nursery/i, "bedroom"],
  [/kitchen|rasoi/i, "kitchen"],
  [/bath|shower|washroom|lavatory/i, "bathroom"],
  [/toilet|\bwc\b|powder/i, "toilet"],
  [/living|hall|drawing|lounge|family/i, "living"],
  [/dining/i, "dining"],
  [/pooja|puja|mandir|prayer/i, "pooja"],
  [/study|office|library|work/i, "study"],
  [/utility|wash|laundry|dry yard/i, "utility"],
  [/balcon|sit-?out|verandah|veranda|deck/i, "balcony"],
  [/parking|garage|porch|car\b/i, "parking"],
  [/stair|lift|elevator/i, "staircase"],
  [/terrace|roof/i, "terrace"],
  [/foyer|entry|entrance|lobby/i, "foyer"],
  [/dress|wardrobe|walk-?in/i, "dress"],
  [/store|storage|pantry/i, "store"],
];

/** What a piece of furniture says about its room. Wiring symbols say nothing. */
const FURNITURE_RULES: Array<[RegExp, RoomType, number]> = [
  [/refrigerator|fridge|^range|stove|kitchen|base-cab|wall-cab|chimney|induction|hob|dishwasher|island|crockery|pantry|microwave/, "kitchen", 2],
  [/toilet|squat|^wc$|wall-hung-wc|shower|bathtub|freestanding-tub|vanity|basin|geyser|towel|grab-bar/, "bathroom", 3],
  [/bed-king/, "master-bedroom", 3],
  [/^bed|nightstand|dresser|dressing|baby-cot|bunk|wardrobe|loft|floor-mattress/, "bedroom", 2],
  [/sofa|^tv|large-tv|armchair|coffee-table|diwan|recliner|loveseat|ottoman|bean-bag|fireplace|bar-unit/, "living", 2],
  [/dining|buffet|hutch/, "dining", 3],
  [/pooja|mandir|tulsi|jhula/, "pooja", 4],
  [/study|desk|office|bookshelf|filing|conference|wfh/, "study", 2],
  [/washer|washing|dryer|utility-sink|cloth-stand|iron-board/, "utility", 2],
  [/^car$|suv|motorcycle|scooter|bicycle|car-charger|ev-charger/, "parking", 3],
  [/stair|elevator/, "staircase", 4],
  [/shoe|foyer-console/, "foyer", 1],
  [/plant|tree|shrub|planter|outdoor|swing-chair/, "balcony", 1],
];

/** Best guess at a room's type, or null when nothing in the name or the contents is conclusive. */
export function inferRoomType(name: string, furniture: Array<Pick<FurniturePiece, "catalogId" | "name">>): RoomType | null {
  for (const [re, type] of NAME_RULES) if (re.test(name)) return type;
  const score = new Map<RoomType, number>();
  for (const f of furniture) {
    if (f.catalogId.startsWith("el-")) continue;
    for (const [re, type, weight] of FURNITURE_RULES) {
      if (re.test(f.catalogId)) {
        score.set(type, (score.get(type) ?? 0) + weight);
        break;
      }
    }
  }
  let best: RoomType | null = null;
  let top = 0;
  for (const [type, s] of score) if (s > top) [best, top] = [type, s];
  // A lone plant or shoe rack is not evidence; two real pieces are.
  return top >= 2 ? best : null;
}

export interface Space {
  /** Plan px, ready to become a Room. */
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  type: RoomType;
  name: string;
}

const MIN_AREA_FT2 = 16;
const MIN_SIDE_FT = 3;

/** Angle (mod 90) shared by most wall length, so rotated plans are rasterised along their own walls. */
function wallAngle(floor: FloorPlan): number {
  const bins = new Map<number, number>();
  for (const w of floor.walls) {
    const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
    const a = ((((Math.atan2(w.y2 - w.y1, w.x2 - w.x1) * 180) / Math.PI) % 90) + 90) % 90;
    const k = Math.round(a);
    bins.set(k % 90, (bins.get(k % 90) ?? 0) + len);
  }
  let best = 0;
  let top = 0;
  for (const [k, v] of bins) if (v > top) [best, top] = [k, v];
  return best;
}

function segDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/** Closed areas bounded by walls (and room edges) that no room covers yet. */
export function detectSpaces(floor: FloorPlan): Space[] {
  if (floor.walls.length < 3) return [];
  const theta = wallAngle(floor);
  // Frame over every wall end and room, padded so the outside is one connected region.
  const pad = 6 * PX_PER_FT;
  const pseudo: Room[] = [
    ...floor.rooms,
    ...floor.walls.map((w, i) => ({
      id: `w${i}`,
      type: "other" as RoomType,
      name: "",
      x: Math.min(w.x1, w.x2) - pad,
      y: Math.min(w.y1, w.y2) - pad,
      width: Math.abs(w.x2 - w.x1) + 2 * pad,
      height: Math.abs(w.y2 - w.y1) + 2 * pad,
      rotation: 0,
    })),
  ];
  const frame: Frame = makeFrame(pseudo, theta);
  const { cols, rows } = frame;
  if (cols * rows === 0 || cols * rows > 1_500_000) return [];

  const worldPx = (c: number, r: number) => {
    const w = toWorldFt(frame, frame.ox + (c + 0.5) * CELL, frame.oz + (r + 0.5) * CELL);
    return { x: w.x * PX_PER_FT, y: w.y * PX_PER_FT };
  };

  const BARRIER = 1;
  const grid = new Uint8Array(cols * rows); // 1 barrier, 2 inside an existing room
  const reach = 0.3 * PX_PER_FT;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const p = worldPx(c, r);
      let barrier = false;
      for (const w of floor.walls) {
        if (segDist(p.x, p.y, w.x1, w.y1, w.x2, w.y2) <= Math.max(w.thickness / 2, reach)) {
          barrier = true;
          break;
        }
      }
      if (!barrier) {
        for (const room of floor.rooms) {
          const centre = { x: room.x + room.width / 2, y: room.y + room.height / 2 };
          const local = rotatePoint(p, centre, -room.rotation);
          const dx = Math.min(Math.abs(local.x - room.x), Math.abs(local.x - (room.x + room.width)));
          const dy = Math.min(Math.abs(local.y - room.y), Math.abs(local.y - (room.y + room.height)));
          const inside = local.x >= room.x - reach && local.x <= room.x + room.width + reach && local.y >= room.y - reach && local.y <= room.y + room.height + reach;
          if (inside && Math.min(dx, dy) <= reach) {
            barrier = true;
            break;
          }
        }
      }
      if (barrier) grid[r * cols + c] = BARRIER;
      else if (floor.rooms.some((room) => pointInRoom(room, p))) grid[r * cols + c] = 2;
    }
  }

  // Flood fill the open cells; anything reaching the border is outside.
  const label = new Int32Array(cols * rows);
  const comps: Array<{ cells: number[]; outside: boolean }> = [];
  for (let start = 0; start < grid.length; start++) {
    if (grid[start] !== 0 || label[start]) continue;
    const id = comps.length + 1;
    const cells: number[] = [];
    let outside = false;
    const stack = [start];
    label[start] = id;
    while (stack.length) {
      const i = stack.pop()!;
      cells.push(i);
      const c = i % cols;
      const r = (i - c) / cols;
      if (c === 0 || r === 0 || c === cols - 1 || r === rows - 1) outside = true;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nc = c + dc;
        const nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
        const j = nr * cols + nc;
        if (grid[j] === 0 && !label[j]) {
          label[j] = id;
          stack.push(j);
        }
      }
    }
    comps.push({ cells, outside });
  }

  const spaces: Space[] = [];
  for (const comp of comps) {
    if (comp.outside) continue;
    const set = new Uint8Array(cols * rows);
    for (const i of comp.cells) set[i] = 1;
    // Grow one cell into the wall band so the room reaches the wall centre line, as drawn rooms do.
    for (const i of comp.cells) {
      const c = i % cols;
      const r = (i - c) / cols;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const j = (r + dr) * cols + (c + dc);
        if (grid[j] === BARRIER) set[j] = 1;
      }
    }
    let filled = 0;
    let minC = cols, maxC = 0, minR = rows, maxR = 0;
    for (let i = 0; i < set.length; i++) {
      if (!set[i]) continue;
      filled++;
      const c = i % cols;
      const r = (i - c) / cols;
      minC = Math.min(minC, c); maxC = Math.max(maxC, c); minR = Math.min(minR, r); maxR = Math.max(maxR, r);
    }
    const boxCells = (maxC - minC + 1) * (maxR - minR + 1);
    const rects = filled / boxCells >= 0.85 ? [{ c0: minC, r0: minR, c1: maxC + 1, r1: maxR + 1 }] : decompose(set, frame);
    for (const rect of rects) {
      const wFt = (rect.c1 - rect.c0) * CELL;
      const hFt = (rect.r1 - rect.r0) * CELL;
      if (wFt * hFt < MIN_AREA_FT2 || Math.min(wFt, hFt) < MIN_SIDE_FT) continue;
      const centre = toWorldFt(frame, frame.ox + ((rect.c0 + rect.c1) / 2) * CELL, frame.oz + ((rect.r0 + rect.r1) / 2) * CELL);
      const width = wFt * PX_PER_FT;
      const height = hFt * PX_PER_FT;
      const cx = centre.x * PX_PER_FT;
      const cy = centre.y * PX_PER_FT;
      const draft: Room = { id: "", type: "other", name: "", x: cx - width / 2, y: cy - height / 2, width, height, rotation: theta };
      const inside = floor.furniture.filter((f) => pointInRoom(draft, { x: f.x + f.width / 2, y: f.y + f.height / 2 }));
      const type = inferRoomType("", inside) ?? "other";
      spaces.push({ x: draft.x, y: draft.y, width, height, rotation: theta, type, name: "" });
    }
  }
  return nameSpaces(spaces, floor.rooms);
}

/** "Kitchen", "Bedroom 2": numbered when a name is already taken. */
function nameSpaces(spaces: Space[], existing: Room[]): Space[] {
  const used = new Map<string, number>();
  for (const r of existing) used.set(r.name, (used.get(r.name) ?? 0) + 1);
  return spaces
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((s) => {
      const base = ROOM_PRESETS.find((p) => p.type === s.type)?.defaultName ?? "Room";
      const n = (used.get(base) ?? 0) + 1;
      used.set(base, n);
      return { ...s, name: n === 1 ? base : `${base} ${n}` };
    });
}

export interface DetectResult {
  floor: FloorPlan;
  added: number;
  retyped: number;
}

/** Turn enclosed wall loops into rooms and give untyped rooms a type from their name or contents. */
export function applyDetection(floor: FloorPlan): DetectResult {
  const spaces = detectSpaces(floor);
  const colour = (t: RoomType) => ROOM_PRESETS.find((p) => p.type === t)?.color;
  let retyped = 0;
  const rooms = floor.rooms.map((room) => {
    if (room.type !== "other") return room;
    const inside = floor.furniture.filter((f) => pointInRoom(room, { x: f.x + f.width / 2, y: f.y + f.height / 2 }));
    const type = inferRoomType(room.name, inside);
    if (!type) return room;
    retyped++;
    return { ...room, type, fill: colour(type) ?? room.fill };
  });
  const added: Room[] = spaces.map((s) => ({ id: newId(), type: s.type, name: s.name, x: s.x, y: s.y, width: s.width, height: s.height, rotation: s.rotation, fill: colour(s.type) }));
  return { floor: { ...floor, rooms: [...rooms, ...added] }, added: added.length, retyped };
}

