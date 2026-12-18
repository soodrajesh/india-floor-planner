"use client";

import { useMemo, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { exportScheduleCsv, exportWiringCsv } from "@/components/editor/fileActions";
import { useUiStore } from "@/components/editor/uiStore";
import { dbSchedule, type DbSchedule } from "@/lib/electrical/circuits";
import { MOUNTING_NOTE, pointKindOf, POINT_DEFS } from "@/lib/electrical/points";
import { wiringReport } from "@/lib/electrical/wiring";
import { floorSchedule } from "@/lib/export/schedule";
import { COMPASS_NAMES, vastuReport } from "@/lib/plans/vastu";
import { usePlannerStore } from "@/lib/store/plannerStore";
import type { FloorPlan } from "@/lib/types";
import { areaFtToDisplay, ftToDisplay } from "@/lib/units";

type Tab = "schedule" | "vastu" | "wiring";
const TAB_LABEL: Record<Tab, string> = { schedule: "Room schedule", vastu: "Vastu check", wiring: "Wiring check" };

/** Room schedule (sizes and areas, with CSV export), a Vastu check and a wiring check of the active floor. */
export function ReportDialog({ initial, onClose }: { initial: Tab; onClose: () => void }) {
  const [tab, setTab] = useState(initial);
  const project = usePlannerStore((s) => s.project);
  const floor = project.floors.find((f) => f.id === project.activeFloorId) ?? project.floors[0];
  const schedule = floorSchedule(floor);
  const report = vastuReport(floor, project.northAngle);
  const hasDb = project.floors.some((f) => f.furniture.some((p) => pointKindOf(p.catalogId) === "db"));
  const wiring = wiringReport(floor, hasDb);
  const dbSched = useMemo(() => dbSchedule(project.floors), [project.floors]);
  const addPoints = () => {
    const n = usePlannerStore.getState().addWiringPoints();
    useUiStore.getState().setNotice(n ? `Added ${n} electrical point${n > 1 ? "s" : ""}. Undo removes them.` : "Every room already has its typical points.");
  };

  return (
    <Modal title={`${floor.name}: ${TAB_LABEL[tab].toLowerCase()}`} onClose={onClose} wide>
      <div role="tablist" aria-label="Report" className="mb-3 flex gap-1 border-b border-slate-200">
        {(["schedule", "vastu", "wiring"] as const).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`-mb-px border-b-2 px-3 py-1.5 text-sm ${tab === id ? "border-amber-500 font-semibold" : "border-transparent text-slate-600"}`}
          >
            {TAB_LABEL[id]}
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
      ) : tab === "wiring" ? (
        <WiringTab floor={floor} wiring={wiring} schedule={dbSched} onAdd={addPoints} onCsv={() => exportWiringCsv(project)} />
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

type Wiring = ReturnType<typeof wiringReport>;

function WiringTab({ floor, wiring, schedule, onAdd, onCsv }: { floor: FloorPlan; wiring: Wiring; schedule: DbSchedule; onAdd: () => void; onCsv: () => void }) {
  if (floor.rooms.length === 0) {
    return (
      <p className="py-6 text-center text-slate-600">
        {floor.walls.length > 0
          ? "This floor has walls but no rooms. Automatic wiring works from rooms: add them with the Room tool, or place points by hand from the Wiring symbols."
          : "Add rooms first, then place electrical points from the Wiring symbols or let the app suggest them."}
      </p>
    );
  }
  // Columns: only the kinds that are placed or still wanted somewhere, so the table stays readable.
  const columns = POINT_DEFS.filter((d) => d.kind !== "db" && (wiring.totals[d.kind] || wiring.rows.some((r) => r.missing.some((m) => m.kind === d.kind))));
  return (
    <>
      <p className="mb-3 text-xs text-slate-600">
        Points on this floor, per room. 6 A sockets are for light loads (TV, chargers); 16 A for fridge, microwave, iron and washing machine. AC, geyser, hob, washer and EV get dedicated points. Fans, lights, AC, geysers and exhaust fans from the symbol palette count too.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-600">
            <tr>
              <th className="py-1">Room</th>
              {columns.map((d) => (
                <th key={d.kind} className="px-1 text-right" title={d.name}>
                  {d.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {wiring.rows.map((row) => (
              <tr key={row.roomId} className="border-t border-slate-100 align-top">
                <td className="py-1">
                  {row.roomName}
                  {row.warnings.map((w) => (
                    <div key={w} className="text-xs text-amber-700">
                      ⚠️ {w}
                    </div>
                  ))}
                </td>
                {columns.map((d) => {
                  const have = row.counts[d.kind] ?? 0;
                  const short = row.missing.find((m) => m.kind === d.kind)?.short ?? 0;
                  return (
                    <td key={d.kind} className={`px-1 text-right ${short ? "font-semibold text-amber-700" : ""}`} title={short ? `${short} fewer than typical` : undefined}>
                      {have || "·"}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-slate-300 font-semibold">
              <td className="py-1">Total{wiring.unassigned ? ` (${wiring.unassigned} outside rooms)` : ""}</td>
              {columns.map((d) => (
                <td key={d.kind} className="px-1 text-right">
                  {wiring.totals[d.kind] ?? 0}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="mt-1 text-xs text-slate-600">{MOUNTING_NOTE} Dotted arcs on the plan join each switch board to the lights and fans it controls; hide everything from View → Wiring.</p>
      <p className="mt-1 text-xs text-slate-600">Amber numbers are below the typical count for that room, which scales with its size. A room with no free wall stays amber rather than get a socket behind a wardrobe or a door.</p>

      {schedule.rows.length > 0 && (
        <>
          <h3 className="mt-4 text-sm font-semibold">
            Whole-home DB schedule: {schedule.ways} ways, {schedule.recommendedWays ? `a ${schedule.recommendedWays}-way DB leaves spare` : "needs a main DB plus sub-DBs"}
          </h3>
          <div className="max-h-64 overflow-auto">
            <table className="mt-1 w-full text-left text-sm">
              <thead className="sticky top-0 bg-white text-xs uppercase text-slate-600">
                <tr>
                  <th className="py-1">Way</th>
                  <th>Circuit</th>
                  <th className="text-right">Pts</th>
                  <th className="pl-2">Breaker</th>
                  <th>Wire</th>
                </tr>
              </thead>
              <tbody>
                {schedule.rows.map((c) => (
                  <tr key={c.id} className="border-t border-slate-100 align-top">
                    <td className="py-1 font-mono text-xs">{c.id}</td>
                    <td>
                      {c.name}
                      {schedule.rows.some((r) => r.floor !== c.floor) && <span className="text-xs text-slate-600"> ({c.floor})</span>}
                    </td>
                    <td className="text-right">{c.points}</td>
                    <td className="pl-2">{c.breaker}</td>
                    <td>{c.wire}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-1 text-xs text-slate-600">Dedicated heavy loads (AC, geyser, hob, washer, EV, pump) add up to about {schedule.heavyKw} kW if every one ran at once, which they rarely do. Lights, fans and sockets are not summed because how much runs together is a judgement. The electrician sets the DISCOM sanctioned load and single or three phase supply from the real loads.</p>
          {schedule.notes.map((n) => (
            <p key={n} className="mt-1 text-xs text-slate-600">
              {n}
            </p>
          ))}
        </>
      )}
      {wiring.notes.map((n) => (
        <p key={n} className="mt-2 text-xs text-slate-600">
          {n}
        </p>
      ))}
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onCsv} className="rounded border border-slate-300 px-3 py-1.5 text-sm text-slate-800 hover:bg-slate-50">
          Download CSV (all floors)
        </button>
        <button type="button" onClick={onAdd} className="rounded bg-amber-400 px-3 py-1.5 text-sm font-semibold text-slate-900 hover:bg-amber-300">
          Add typical points to every room
        </button>
      </div>
    </>
  );
}
