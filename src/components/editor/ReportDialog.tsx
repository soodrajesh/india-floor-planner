"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { exportScheduleCsv } from "@/components/editor/fileActions";
import { floorSchedule } from "@/lib/export/schedule";
import { COMPASS_NAMES, vastuReport } from "@/lib/plans/vastu";
import { usePlannerStore } from "@/lib/store/plannerStore";
import { areaFtToDisplay, ftToDisplay } from "@/lib/units";

/** Room schedule (sizes and areas, with CSV export) and a Vastu check of the active floor. */
export function ReportDialog({ initial, onClose }: { initial: "schedule" | "vastu"; onClose: () => void }) {
  const [tab, setTab] = useState(initial);
  const project = usePlannerStore((s) => s.project);
  const floor = project.floors.find((f) => f.id === project.activeFloorId) ?? project.floors[0];
  const schedule = floorSchedule(floor);
  const report = vastuReport(floor, project.northAngle);

  return (
    <Modal title={`${floor.name}: ${tab === "schedule" ? "room schedule" : "Vastu check"}`} onClose={onClose} wide>
      <div role="tablist" aria-label="Report" className="mb-3 flex gap-1 border-b border-slate-200">
        {(["schedule", "vastu"] as const).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`-mb-px border-b-2 px-3 py-1.5 text-sm ${tab === id ? "border-amber-500 font-semibold" : "border-transparent text-slate-600"}`}
          >
            {id === "schedule" ? "Room schedule" : "Vastu check"}
          </button>
        ))}
      </div>

      {tab === "schedule" ? (
        <>
          {schedule.rows.length === 0 ? (
            <p className="py-6 text-center text-slate-600">No rooms on this floor yet.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-600">
                <tr>
                  <th className="py-1">Room</th>
                  <th>Type</th>
                  <th className="text-right">Width</th>
                  <th className="text-right">Depth</th>
                  <th className="text-right">Area</th>
                </tr>
              </thead>
              <tbody>
                {schedule.rows.map((r, i) => (
                  <tr key={i} className="border-t border-slate-100">
                    <td className="py-1">{r.name}</td>
                    <td>{r.type}</td>
                    <td className="text-right">{ftToDisplay(r.widthFt, project.unit)}</td>
                    <td className="text-right">{ftToDisplay(r.heightFt, project.unit)}</td>
                    <td className="text-right">{areaFtToDisplay(r.areaSqFt, project.unit)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 font-semibold">
                  <td className="py-1" colSpan={4}>
                    Total ({schedule.doors} doors, {schedule.windows} windows, {schedule.furniture} furniture items)
                  </td>
                  <td className="text-right">{areaFtToDisplay(schedule.totalSqFt, project.unit)}</td>
                </tr>
              </tfoot>
            </table>
          )}
          <div className="mt-4 flex justify-end">
            <button type="button" onClick={() => exportScheduleCsv(project)} className="rounded bg-amber-400 px-3 py-1.5 text-sm font-semibold text-slate-900 hover:bg-amber-300">
              Download CSV (all floors)
            </button>
          </div>
        </>
      ) : report.score === null ? (
        <p className="py-6 text-center text-slate-600">Add rooms such as a kitchen, pooja room, master bedroom or toilets to get a Vastu check.</p>
      ) : (
        <>
          <p className="mb-3 text-lg font-semibold">
            Score {report.score}% <span className="text-xs font-normal text-slate-600">of checked rooms sit on their ideal side (north set to {Math.round(project.northAngle)}°)</span>
          </p>
          <ul className="divide-y divide-slate-100">
            {report.entrance && (
              <li className="flex items-center gap-2 py-1.5">
                <span aria-hidden>{report.entrance.ok ? "✅" : "⚠️"}</span>
                <span className="flex-1">Main entrance faces {report.entrance.direction ? COMPASS_NAMES[report.entrance.direction] : "the centre"}</span>
                <span className="text-xs text-slate-600">ideal: north, north-east or east</span>
              </li>
            )}
            {report.findings.map((f) => (
              <li key={f.roomId} className="flex items-center gap-2 py-1.5">
                <span aria-hidden>{f.ok ? "✅" : "⚠️"}</span>
                <span className="flex-1">
                  {f.roomName} is {f.direction ? `in the ${COMPASS_NAMES[f.direction]}` : "at the centre"}
                </span>
                <span className="text-xs text-slate-600">ideal: {f.ideal}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-slate-600">Vastu guidance varies between practitioners. Treat this as a checklist, not a verdict.</p>
        </>
      )}
    </Modal>
  );
}
