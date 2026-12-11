"use client";

import { Modal } from "@/components/ui/Modal";

const GROUPS: Array<[string, Array<[string, string]>]> = [
  ["Tools", [["V", "Select"], ["R", "Room"], ["W", "Wall"], ["M", "Measure"], ["H", "Pan"], ["D", "Door"], ["Esc", "Cancel / back to Select"]]],
  ["Edit", [["Ctrl/⌘ Z", "Undo"], ["Ctrl/⌘ Shift Z", "Redo"], ["Ctrl/⌘ C / X / V", "Copy / cut / paste at pointer"], ["Ctrl/⌘ D", "Duplicate"], ["Ctrl/⌘ A", "Select all"], ["Delete", "Delete selection"], ["Arrows", "Nudge 6 in (Shift resizes)"]]],
  ["View", [["Ctrl/⌘ +  /  −", "Zoom in / out"], ["Ctrl/⌘ 0", "Fit plan"], ["Scroll / pinch", "Zoom (mouse wheel, trackpad pinch, touch pinch)"], ["Space + drag", "Pan"], ["?", "This help"]]],
  ["Drawing", [["Drag on empty space", "Select several items (Shift adds)"], ["Wall tool", "Click-click or press-drag-release"], ["Measure tool", "Press-drag-release; Shift keeps it straight"], ["Pink dashed line", "Your item lines up with another"]]],
];

export function HelpDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Keyboard and mouse" onClose={onClose} wide>
      <div className="grid gap-4 sm:grid-cols-2">
        {GROUPS.map(([title, rows]) => (
          <section key={title}>
            <h3 className="mb-1 text-xs font-semibold uppercase text-slate-600">{title}</h3>
            <dl className="space-y-1">
              {rows.map(([key, what]) => (
                <div key={key} className="flex gap-2">
                  <dt className="w-36 shrink-0">
                    <kbd className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-mono text-xs">{key}</kbd>
                  </dt>
                  <dd className="text-slate-700">{what}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Modal>
  );
}
