import { confirmDialog } from "@/components/ui/dialogs";
import { getTemplate } from "@/lib/plans/templates";
import { usePlannerStore } from "@/lib/store/plannerStore";

/** Apply a template, asking first when it would replace drawn work. Returns whether it was applied. */
export async function applyTemplateWithConfirm(id: string): Promise<boolean> {
  const template = getTemplate(id);
  if (!template) return false;
  const { project, activeFloor } = usePlannerStore.getState();
  const floorHasWork = (f: { rooms: unknown[]; furniture: unknown[]; walls: unknown[]; openings: unknown[] }) =>
    f.rooms.length + f.furniture.length + f.walls.length + f.openings.length > 0;
  const isHouse = template.category === "house";
  const hasWork = isHouse ? project.floors.some(floorHasWork) : floorHasWork(activeFloor());
  if (hasWork) {
    const ok = await confirmDialog(
      isHouse
        ? `"${template.name}" replaces every floor of this plan with its ${template.floors.length} floor${template.floors.length === 1 ? "" : "s"}. You can undo it.`
        : `"${template.name}" replaces everything on the current floor. You can undo it.`,
      { title: "Replace this plan?", confirmLabel: "Use template" },
    );
    if (!ok) return false;
  }
  usePlannerStore.getState().applyTemplate(id);
  return true;
}
