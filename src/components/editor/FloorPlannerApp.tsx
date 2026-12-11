"use client";

import { useEffect } from "react";
import { EditorShell } from "@/components/editor/EditorShell";
import { useEditorShortcuts } from "@/components/editor/useEditorShortcuts";
import { startAutosave } from "@/lib/storage/autosave";
import { usePlannerStore } from "@/lib/store/plannerStore";

export function FloorPlannerApp() {
  const hydrate = usePlannerStore((s) => s.hydrate);
  const hydrated = usePlannerStore((s) => s.hydrated);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => (hydrated ? startAutosave() : undefined), [hydrated]);

  useEditorShortcuts();

  if (!hydrated) {
    return (
      <div role="status" className="flex h-screen items-center justify-center bg-[#e8eaed] text-slate-600">
        Loading plan…
      </div>
    );
  }
  return <EditorShell />;
}
