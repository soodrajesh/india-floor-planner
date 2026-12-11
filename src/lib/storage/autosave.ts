import { usePlannerStore } from "@/lib/store/plannerStore";
import { saveProject } from "./persistence";

const DEBOUNCE_MS = 400;

/**
 * Persist the project whenever it changes, coalescing bursts such as a drag into one write.
 * Flushes when the tab hides or closes so the last edit is never lost. Returns a cleanup function.
 */
export function startAutosave(): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let saved = usePlannerStore.getState().project;

  const flush = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    const { project, setSaveError } = usePlannerStore.getState();
    if (project === saved) return;
    saved = project;
    const result = saveProject(project);
    setSaveError(result.ok ? null : result.reason);
  };

  const unsubscribe = usePlannerStore.subscribe((state) => {
    if (state.project === saved || !state.hydrated) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(flush, DEBOUNCE_MS);
  });
  const onHide = () => {
    if (document.visibilityState === "hidden") flush();
  };
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", onHide);

  return () => {
    flush();
    unsubscribe();
    window.removeEventListener("pagehide", flush);
    document.removeEventListener("visibilitychange", onHide);
  };
}
