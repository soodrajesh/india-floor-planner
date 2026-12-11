"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { confirmDialog } from "@/components/ui/dialogs";
import { deleteStoredProject, listStoredProjects, loadStoredProject } from "@/lib/storage/persistence";
import { usePlannerStore } from "@/lib/store/plannerStore";

/** Plans kept in this browser. Opening one replaces the current plan (which stays saved). */
export function PlansDialog({ onClose }: { onClose: () => void }) {
  const [plans, setPlans] = useState(() => listStoredProjects());
  const currentId = usePlannerStore((s) => s.project.id);

  return (
    <Modal title="My plans" onClose={onClose} wide>
      <p className="mb-3 text-xs text-slate-600">
        Plans are stored only in this browser, up to 10. Clearing site data deletes them, so export a JSON copy of anything you need to keep.
      </p>
      {plans.length === 0 ? (
        <p className="py-6 text-center text-slate-600">No saved plans yet.</p>
      ) : (
        <ul className="divide-y divide-slate-200">
          {plans.map((plan) => (
            <li key={plan.id} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">
                  {plan.name} {plan.id === currentId && <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">open</span>}
                </div>
                <div className="text-xs text-slate-600">
                  {plan.floors} floor{plan.floors === 1 ? "" : "s"} · {plan.rooms} rooms · saved {new Date(plan.updatedAt).toLocaleString()}
                </div>
              </div>
              <button
                type="button"
                disabled={plan.id === currentId}
                className="rounded border border-slate-300 px-3 py-1 text-xs font-semibold hover:bg-slate-50 disabled:opacity-40"
                onClick={() => {
                  const project = loadStoredProject(plan.id);
                  if (!project) return;
                  usePlannerStore.getState().replaceProject(project);
                  usePlannerStore.getState().requestFitToPlan();
                  onClose();
                }}
              >
                Open
              </button>
              <button
                type="button"
                disabled={plan.id === currentId}
                className="rounded border border-red-300 px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-40"
                onClick={async () => {
                  if (!(await confirmDialog(`Delete "${plan.name}" from this browser? This cannot be undone.`, { title: "Delete plan?", confirmLabel: "Delete", danger: true }))) return;
                  deleteStoredProject(plan.id);
                  setPlans(listStoredProjects());
                }}
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
