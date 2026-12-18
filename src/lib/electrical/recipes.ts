import { pxToFt } from "@/lib/units";
import type { PointKind } from "./points";
import type { Room, RoomType } from "@/lib/types";

/** Typical point counts per room, from common Indian residential practice. A starting checklist, not a code requirement. */
export type Recipe = Partial<Record<PointKind, number>>;

/** Base counts for a typical room of each type. `recipeFor` scales lights, fans and sockets with the actual room. */
export const ROOM_RECIPES: Record<RoomType, Recipe> = {
  living: { light: 3, fan: 2, ac: 1, "socket-6a": 4, "socket-16a": 1, tv: 1, data: 1, switchboard: 2 },
  "master-bedroom": { light: 2, fan: 1, ac: 1, "socket-6a": 4, "socket-16a": 1, tv: 1, switchboard: 2 },
  bedroom: { light: 2, fan: 1, ac: 1, "socket-6a": 3, "socket-16a": 1, switchboard: 1 },
  kitchen: { light: 2, exhaust: 1, "socket-6a": 1, "socket-16a": 2, fridge: 1, chimney: 1, induction: 1, switchboard: 1 },
  dining: { light: 1, fan: 1, "socket-6a": 2, switchboard: 1 },
  bathroom: { light: 1, exhaust: 1, geyser: 1, switchboard: 1 },
  toilet: { light: 1, exhaust: 1, switchboard: 1 },
  pooja: { light: 1, "socket-6a": 1, switchboard: 1 },
  balcony: { light: 1, "socket-6a": 1, switchboard: 1 },
  utility: { light: 1, exhaust: 1, washing: 1, "socket-16a": 1, switchboard: 1 },
  study: { light: 2, fan: 1, ac: 1, "socket-6a": 4, "socket-16a": 1, data: 1, switchboard: 1 },
  store: { light: 1, "socket-6a": 1, switchboard: 1 },
  foyer: { light: 1, "socket-6a": 1, bell: 1, cctv: 1, switchboard: 1 },
  parking: { light: 1, ev: 1, "socket-16a": 1, switchboard: 1 },
  staircase: { light: 1, switchboard: 1 },
  terrace: { light: 1, "socket-6a": 1, switchboard: 1 },
  dress: { light: 1, "socket-6a": 1, switchboard: 1 },
  other: { light: 1, "socket-6a": 1, switchboard: 1 },
};

/** Rooms where people sit and plug things in, so sockets grow with the walls. Passages and balconies do not need more. */
const SOCKET_SCALED: RoomType[] = ["living", "master-bedroom", "bedroom", "study", "dining"];

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

/**
 * Counts for this particular room. The base recipe is the floor; bigger rooms get more lights (about one per 70 sq ft),
 * fans (one per 140 sq ft) and 6 A sockets (one per 10 ft of wall), each capped so a hall does not explode.
 * Long narrow rooms (passages) get a light every 9 ft. These ratios are rules of thumb, not code.
 */
export function recipeFor(room: Room): Recipe {
  const recipe: Recipe = { ...(ROOM_RECIPES[room.type] ?? ROOM_RECIPES.other) };
  const w = pxToFt(room.width);
  const h = pxToFt(room.height);
  const area = w * h;
  const perimeter = 2 * (w + h);
  const long = Math.max(w, h);
  const short = Math.max(Math.min(w, h), 0.1);
  const base = (k: PointKind) => recipe[k] ?? 0;
  if (recipe.light) {
    recipe.light = clamp(Math.ceil(area / 70), base("light"), base("light") + 3);
    if (long / short >= 3) recipe.light = Math.max(recipe.light, Math.ceil(long / 9));
  }
  if (recipe.fan) recipe.fan = clamp(Math.ceil(area / 140), base("fan"), base("fan") + 2);
  if (recipe["socket-6a"] && SOCKET_SCALED.includes(room.type)) recipe["socket-6a"] = clamp(Math.round(perimeter / 10), base("socket-6a"), base("socket-6a") + 4);
  return recipe;
}
