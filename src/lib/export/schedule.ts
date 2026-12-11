import { ROOM_TYPE_LABEL } from "@/lib/constants";
import { areaFtToDisplay, ftToDisplay, pxToFt } from "@/lib/units";
import type { FloorPlan, Project } from "@/lib/types";

export interface ScheduleRow {
  name: string;
  type: string;
  widthFt: number;
  heightFt: number;
  areaSqFt: number;
}

export interface FloorSchedule {
  floorName: string;
  rows: ScheduleRow[];
  totalSqFt: number;
  doors: number;
  windows: number;
  furniture: number;
}

export function floorSchedule(floor: FloorPlan): FloorSchedule {
  const rows = floor.rooms.map((room) => {
    const widthFt = pxToFt(room.width);
    const heightFt = pxToFt(room.height);
    return {
      name: room.name,
      type: ROOM_TYPE_LABEL[room.type] ?? room.type,
      widthFt,
      heightFt,
      areaSqFt: widthFt * heightFt,
    };
  });
  const doors = floor.openings.filter((o) => o.type === "door").length;
  return {
    floorName: floor.name,
    rows,
    totalSqFt: rows.reduce((sum, r) => sum + r.areaSqFt, 0),
    doors,
    windows: floor.openings.length - doors,
    furniture: floor.furniture.length,
  };
}

const csvCell = (value: string) => (/[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

/** One CSV for every floor. Sizes and areas follow the project's unit. */
export function scheduleCsv(project: Project): string {
  const lines = [["Floor", "Room", "Type", "Width", "Depth", "Area"].join(",")];
  for (const floor of project.floors) {
    const schedule = floorSchedule(floor);
    for (const r of schedule.rows) {
      lines.push(
        [
          schedule.floorName,
          r.name,
          r.type,
          ftToDisplay(r.widthFt, project.unit),
          ftToDisplay(r.heightFt, project.unit),
          areaFtToDisplay(r.areaSqFt, project.unit),
        ]
          .map(csvCell)
          .join(","),
      );
    }
    lines.push([schedule.floorName, "Total", "", "", "", areaFtToDisplay(schedule.totalSqFt, project.unit)].map(csvCell).join(","));
  }
  return lines.join("\n");
}
