import { usePlannerStore } from "@/lib/store/plannerStore";

/** Touch screens and pens need bigger handles than a mouse. */
export function isCoarsePointer(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.("(pointer: coarse)").matches;
}

/**
 * Sizes for drag handles in plan units. Handles keep one on-screen size (about 12 px for a mouse, 22 px for a finger)
 * at every zoom level, instead of shrinking to a speck when the plan is zoomed out.
 */
export function useHandleSizes() {
  const scale = usePlannerStore((s) => s.stageScale);
  const coarse = isCoarsePointer();
  const px = coarse ? 22 : 12;
  return {
    /** Edge length of a square resize handle. */
    size: px / scale,
    /** Radius of a round rotate knob or wall end point. */
    radius: (px * 0.75) / scale,
    /** How far the rotate knob floats beyond the item. */
    reach: (coarse ? 44 : 26) / scale,
    coarse,
  };
}
