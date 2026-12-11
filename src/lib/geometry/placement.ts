import { newId } from "@/lib/id";
import { segmentDistance } from "./hit";
import { itemPoints } from "./transform";
import { PX_PER_FT, ROOM_PRESETS } from "@/lib/constants";
import { getCatalogItem } from "@/lib/catalog/objectCatalog";
import { snapPx } from "@/lib/units";
import type { FloorPlan, FurniturePiece, Opening, Room, Selection } from "@/lib/types";

export interface PlacementResult {
  floor: FloorPlan;
  selection: Selection;
}

function roomFromCatalog(
  roomType: Room["type"],
  cx: number,
  cy: number,
  widthFt: number,
  heightFt: number,
  snap: boolean,
): Room {
  const preset = ROOM_PRESETS.find((p) => p.type === roomType);
  const w = widthFt * PX_PER_FT;
  const h = heightFt * PX_PER_FT;
  return {
    id: newId(),
    type: roomType,
    name: preset?.defaultName ?? "Room",
    x: Math.max(PX_PER_FT, snapPx(cx - w / 2, snap)),
    y: Math.max(PX_PER_FT, snapPx(cy - h / 2, snap)),
    width: w,
    height: h,
    rotation: 0,
  };
}

export interface EdgeSnap {
  x: number;
  y: number;
  /** Degrees; the direction of the wall or room edge the point sits on. */
  rotation: number;
  snapped: boolean;
}

/**
 * Snap a point onto the nearest wall or room edge within `threshold` px.
 * Works for rotated rooms and slanted walls; the opening takes the edge's direction.
 */
export function snapToEdge(x: number, y: number, floor: FloorPlan, threshold = 28): EdgeSnap {
  let best: EdgeSnap & { d: number } = { x, y, rotation: 0, snapped: false, d: threshold };
  const consider = (x1: number, y1: number, x2: number, y2: number) => {
    const hit = segmentDistance(x, y, x1, y1, x2, y2);
    if (hit.dist >= best.d) return;
    const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
    best = { x: x1 + (x2 - x1) * hit.t, y: y1 + (y2 - y1) * hit.t, rotation: (angle + 360) % 360, snapped: true, d: hit.dist };
  };
  for (const room of floor.rooms) {
    const c = itemPoints(floor, { kind: "room", id: room.id });
    for (let i = 0; i < c.length; i++) consider(c[i].x, c[i].y, c[(i + 1) % c.length].x, c[(i + 1) % c.length].y);
  }
  for (const wall of floor.walls) consider(wall.x1, wall.y1, wall.x2, wall.y2);
  return { x: best.x, y: best.y, rotation: best.rotation, snapped: best.snapped };
}

export function placeCatalogAt(
  catalogId: string,
  cx: number,
  cy: number,
  floor: FloorPlan,
  options: { snapGrid: boolean; snapObjects: boolean },
): PlacementResult | null {
  const item = getCatalogItem(catalogId);
  if (!item) return null;

  const snap = options.snapGrid;

  if (item.kind === "room" && item.roomType) {
    const room = roomFromCatalog(item.roomType, cx, cy, item.widthFt, item.heightFt, snap);
    return {
      floor: { ...floor, rooms: [...floor.rooms, room] },
      selection: { kind: "room", id: room.id },
    };
  }

  if (item.kind === "opening" && item.openingType) {
    let x = snapPx(cx, snap);
    let y = snapPx(cy, snap);
    let rotation = 0;
    if (options.snapObjects) {
      const snapped = snapToEdge(x, y, floor);
      x = snapped.x;
      y = snapped.y;
      rotation = snapped.rotation;
    }
    const opening: Opening = {
      id: newId(),
      catalogId: item.id,
      type: item.openingType,
      style: item.openingStyle ?? (item.openingType === "door" ? "single" : "standard"),
      label: item.name,
      x: x - (item.widthFt * PX_PER_FT) / 2,
      y: y,
      width: item.widthFt * PX_PER_FT,
      rotation,
    };
    return {
      floor: { ...floor, openings: [...floor.openings, opening] },
      selection: { kind: "opening", id: opening.id },
    };
  }

  if (item.kind === "furniture") {
    const w = item.widthFt * PX_PER_FT;
    const h = item.heightFt * PX_PER_FT;
    const piece: FurniturePiece = {
      id: newId(),
      catalogId: item.id,
      name: item.name,
      x: Math.max(0, snapPx(cx - w / 2, snap)),
      y: Math.max(0, snapPx(cy - h / 2, snap)),
      width: w,
      height: h,
      rotation: 0,
      fill: item.fill,
    };
    return {
      floor: { ...floor, furniture: [...floor.furniture, piece] },
      selection: { kind: "furniture", id: piece.id },
    };
  }

  return null;
}