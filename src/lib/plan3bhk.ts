import { PX_PER_FT } from "./constants";
import type { FloorPlan, FurniturePiece, Opening, Room, RoomType } from "./types";

const p = (ft: number) => ft * PX_PER_FT;

function room(type: RoomType, name: string, x: number, y: number, w: number, h: number): Room {
  return {
    id: crypto.randomUUID(),
    type,
    name,
    x: p(x),
    y: p(y),
    width: p(w),
    height: p(h),
    rotation: 0,
  };
}

function piece(
  catalogId: string,
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  rotation = 0,
): FurniturePiece {
  return {
    id: crypto.randomUUID(),
    catalogId,
    name,
    x: p(x),
    y: p(y),
    width: p(w),
    height: p(h),
    rotation,
  };
}

function door(label: string, catalogId: string, x: number, y: number, w: number, rotation = 0): Opening {
  return {
    id: crypto.randomUUID(),
    catalogId,
    type: "door",
    style: catalogId.includes("double") ? "double" : catalogId.includes("main") ? "main-gate" : "single",
    label,
    x: p(x),
    y: p(y),
    width: p(w),
    rotation,
  };
}

function win(label: string, x: number, y: number, w: number, rotation = 90): Opening {
  return {
    id: crypto.randomUUID(),
    catalogId: "win-standard",
    type: "window",
    style: "standard",
    label,
    x: p(x),
    y: p(y),
    width: p(w),
    rotation,
  };
}

/** Furnished 3 BHK, about 1,450 sq ft of room rectangles. Coordinates are feet. */
export function build3BhkFloor(floor: FloorPlan): FloorPlan {
  const rooms: Room[] = [
    room("foyer", "Foyer", 0, 0, 8, 6),
    room("living", "Living", 0, 6, 16, 14),
    room("dining", "Dining", 16, 6, 10, 10),
    room("kitchen", "Kitchen", 26, 6, 12, 10),
    room("utility", "Utility", 26, 16, 6, 6),
    room("pooja", "Pooja", 32, 16, 6, 6),
    room("store", "Store", 16, 16, 6, 6),
    room("bedroom", "Bedroom 2", 0, 20, 12, 12),
    room("bedroom", "Bedroom 3", 12, 20, 12, 12),
    room("master-bedroom", "Master", 24, 22, 14, 12),
    room("bathroom", "Common Bath", 0, 32, 8, 6),
    room("toilet", "Bath 3", 8, 32, 6, 6),
    room("bathroom", "Master Bath", 38, 22, 6, 8),
    room("balcony", "Living Balcony", 0, 38, 16, 4),
    room("balcony", "Master Balcony", 24, 34, 14, 4),
    room("study", "Study", 22, 16, 4, 6),
  ];

  const openings: Opening[] = [
    door("Main door", "door-main-gate", 2, 0, 4, 0),
    door("Living", "door-double", 6, 6, 5, 0),
    door("Dining", "door-doorway", 16, 8, 4, 90),
    door("Kitchen", "door-single", 26, 8, 3, 90),
    door("Utility", "door-30", 28, 16, 2.5, 0),
    door("Pooja", "door-30", 34, 16, 2.5, 0),
    door("Store", "door-30", 18, 16, 2.5, 0),
    door("Bed 2", "door-single", 4, 20, 3, 0),
    door("Bed 3", "door-single", 16, 20, 3, 0),
    door("Master", "door-single", 28, 22, 3.5, 0),
    door("Common bath", "door-toilet", 2, 32, 2.5, 0),
    door("Bath 3", "door-toilet", 10, 32, 2.5, 0),
    door("Master bath", "door-toilet", 38, 24, 2.5, 90),
    win("Living", 2, 6, 5, 0),
    win("Dining", 22, 6, 4, 0),
    win("Kitchen", 32, 6, 4, 0),
    win("Bed 2", 2, 20, 4, 0),
    win("Bed 3", 18, 20, 4, 0),
    win("Master", 30, 22, 5, 0),
    win("Bath", 2, 32, 2, 0),
  ];

  const furniture: FurniturePiece[] = [
    piece("shoe-rack", "Shoe rack", 0.4, 0.4, 3, 1),
    piece("console", "Console", 4.5, 0.4, 3, 1),
    piece("sofa-3", "3-seater", 1, 14, 7, 3),
    piece("sofa-2", "2-seater", 1, 9, 5, 3),
    piece("coffee-table", "Coffee table", 4, 12, 4, 2),
    piece("armchair", "Armchair", 12, 14, 3, 3),
    piece("tv-unit", "TV unit", 8, 6.4, 6, 1.5),
    piece("rug", "Rug", 2, 10, 8, 5),
    piece("ac-unit", "AC", 12, 6.3, 3, 0.75),
    piece("dining-6", "Dining", 18, 8, 6, 3.5),
    piece("crockery", "Crockery", 16.4, 12, 5, 1.5),
    piece("kitchen-counter", "Counter", 26.4, 6.4, 8, 2),
    piece("stove", "Hob", 28, 6.5, 2.5, 2),
    piece("sink-kitchen", "Sink", 31, 6.5, 2.5, 2),
    piece("chimney", "Chimney", 28, 8.6, 3, 1.5),
    piece("fridge", "Fridge", 35, 6.5, 2.5, 2.5),
    piece("tall-unit", "Tall unit", 35, 9.5, 2, 2),
    piece("microwave", "Microwave", 33, 9.5, 2, 1.5),
    piece("washing", "Washer", 26.4, 16.4, 2, 2),
    piece("utility-sink", "Utility sink", 29, 16.4, 2, 1.5),
    piece("mandir-unit", "Mandir", 32.4, 16.4, 4, 2),
    piece("bed-queen", "Queen bed", 1, 22, 5, 6.5),
    piece("wardrobe", "Wardrobe", 0.4, 29, 7, 2),
    piece("nightstand", "Side table", 6.2, 24, 1.5, 1.5),
    piece("study-desk", "Desk", 8, 20.4, 3, 2),
    piece("bed-double", "Double bed", 13, 22, 4.5, 6.5),
    piece("wardrobe", "Wardrobe", 12.4, 29, 6, 2),
    piece("chest", "Chest", 20, 20.4, 3, 1.5),
    piece("bed-king", "King bed", 26, 24, 6.5, 6.5),
    piece("wardrobe", "Master wardrobe", 24.4, 22.4, 7, 2),
    piece("dressing", "Dressing", 32, 30, 3.5, 1.5),
    piece("nightstand", "Nightstand L", 25.2, 27, 1.5, 1.5),
    piece("nightstand", "Nightstand R", 32.6, 27, 1.5, 1.5),
    piece("ac-unit", "AC", 33, 22.3, 3, 0.75),
    piece("wc", "WC", 0.5, 32.4, 2.5, 1.5),
    piece("basin", "Basin", 4, 32.4, 2, 1.5),
    piece("shower", "Shower", 0.5, 35, 3, 2.5),
    piece("wc", "WC", 8.4, 32.4, 2.5, 1.5),
    piece("basin", "Basin", 11.2, 32.4, 2, 1.5),
    piece("wc", "WC", 38.4, 22.4, 2.5, 1.5),
    piece("vanity", "Vanity", 38.4, 25, 4, 1.5),
    piece("shower", "Shower", 38.4, 27, 3, 2.5),
    piece("geyser", "Geyser", 41.5, 22.4, 1.5, 1),
    piece("bookshelf", "Books", 22.2, 16.4, 3, 1),
    piece("study-desk", "Study desk", 22.2, 18.5, 3.5, 2),
    piece("office-chair", "Chair", 23, 20.2, 2, 2),
  ];

  return { ...floor, rooms, walls: [], openings, furniture, measures: [] };
}