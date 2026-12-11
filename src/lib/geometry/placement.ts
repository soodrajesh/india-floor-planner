import { newId } from "@/lib/id";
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

/** Snap opening center to nearest room edge when within threshold (px). */
export function snapToRoomEdge(
  x: number,
  y: number,
  floor: FloorPlan,
  threshold = 28,
): { x: number; y: number; rotation: number } {
  let best = { x, y, rotation: 0, d: threshold };

  for (const room of floor.rooms) {
    const edges = [
      { x: room.x + room.width / 2, y: room.y, rotation: 0 },
      { x: room.x + room.width, y: room.y + room.height / 2, rotation: 90 },
      { x: room.x + room.width / 2, y: room.y + room.height, rotation: 180 },
      { x: room.x, y: room.y + room.height / 2, rotation: 270 },
    ];
    for (const e of edges) {
      const d = Math.hypot(e.x - x, e.y - y);
      if (d < best.d) best = { ...e, d };
    }
  }

  return { x: best.x, y: best.y, rotation: best.rotation };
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
      const snapped = snapToRoomEdge(x, y, floor);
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