"use client";

import { useEffect } from "react";
import { EditorShell } from "@/components/editor/EditorShell";
import { useEditorShortcuts } from "@/components/editor/useEditorShortcuts";
import { startExportReminder } from "@/components/editor/exportReminder";
import { useUiStore } from "@/components/editor/uiStore";
import { confirmDialog } from "@/components/ui/dialogs";
import { decodeShareFragment, hasShareFragment } from "@/lib/export/shareLink";
import { installGlobalErrorReporting } from "@/lib/telemetry";
import { newId } from "@/lib/id";
import { startAutosave } from "@/lib/storage/autosave";
import { usePlannerStore } from "@/lib/store/plannerStore";

export function FloorPlannerApp() {
  const hydrate = usePlannerStore((s) => s.hydrate);
  const hydrated = usePlannerStore((s) => s.hydrated);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => (hydrated ? startAutosave() : undefined), [hydrated]);

  useEffect(() => installGlobalErrorReporting(), []);

  useEffect(() => (hydrated ? startExportReminder() : undefined), [hydrated]);

  // A shared link carries the whole plan in the URL fragment. Offer to open it as a new plan, then clear the fragment.
  // Checked on load and again whenever the fragment changes, which is what pasting a link into an open tab does.
  useEffect(() => {
    if (!hydrated) return;
    const openShared = () => {
      if (!hasShareFragment(window.location.hash)) return;
      const hash = window.location.hash;
      history.replaceState(null, "", window.location.pathname + window.location.search);
      void (async () => {
        try {
          const shared = await decodeShareFragment(hash);
          const ok = await confirmDialog(`Open the shared plan "${shared.name}"? Your current plan stays saved under File > My plans.`, {
            title: "Open shared plan?",
            confirmLabel: "Open",
          });
          if (!ok) return;
          const store = usePlannerStore.getState();
          store.replaceProject({ ...shared, id: newId() });
          store.requestFitToPlan();
        } catch {
          useUiStore.getState().setNotice("That share link is damaged or incomplete.");
        }
      })();
    };
    openShared();
    window.addEventListener("hashchange", openShared);
    return () => window.removeEventListener("hashchange", openShared);
  }, [hydrated]);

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
