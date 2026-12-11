import { usePlannerStore } from "@/lib/store/plannerStore";
import { useUiStore } from "./uiStore";

const REMIND_AFTER_MS = 15 * 60 * 1000;
const CHECK_EVERY_MS = 60 * 1000;

let dirty = false;
let lastBackup = Date.now();
let reminded = false;

/** Call after any export so the reminder starts counting from there. */
export function markBackedUp(): void {
  dirty = false;
  reminded = false;
  lastBackup = Date.now();
}

/**
 * Plans live only in this browser, so nudge once if there are edits and no export for 15 minutes.
 * Returns a cleanup function.
 */
export function startExportReminder(): () => void {
  const unsubscribe = usePlannerStore.subscribe((state, prev) => {
    if (state.project.floors !== prev.project.floors) dirty = true;
  });
  const timer = setInterval(() => {
    if (!dirty || reminded || Date.now() - lastBackup < REMIND_AFTER_MS) return;
    reminded = true;
    useUiStore.getState().setNotice("Reminder: plans are saved only in this browser. Use File > Export JSON to keep a copy.");
  }, CHECK_EVERY_MS);
  return () => {
    unsubscribe();
    clearInterval(timer);
  };
}
