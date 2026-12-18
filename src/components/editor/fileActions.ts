import { markBackedUp } from "@/components/editor/exportReminder";
import { renderPlanPng } from "@/components/canvas/stageRegistry";
import { PX_PER_FT } from "@/lib/constants";
import { floorToDxf } from "@/lib/export/dxf";
import { buildPlanPdf } from "@/lib/export/pdf";
import { scheduleCsv } from "@/lib/export/schedule";
import { wiringCsv } from "@/lib/electrical/wiring";
import { encodeShareFragment, MAX_SHARE_LENGTH } from "@/lib/export/shareLink";
import { exportProjectJson, importProjectJson, MAX_IMPORT_BYTES, ProjectFormatError } from "@/lib/storage/persistence";
import type { Project } from "@/lib/types";

function slug(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "floor-plan";
}

function download(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportJson(project: Project): void {
  markBackedUp();
  download(new Blob([exportProjectJson(project)], { type: "application/json" }), `${slug(project.name)}.json`);
}

/** Returns false when there was nothing to render. */
export async function exportPng(project: Project): Promise<boolean> {
  const blob = await renderPlanPng();
  if (!blob) return false;
  download(blob, `${slug(project.name)}.png`);
  return true;
}

/** Read a plan file chosen by the user. Throws an Error with a message safe to show. */
export async function readPlanFile(file: File): Promise<Project> {
  if (file.size > MAX_IMPORT_BYTES) throw new ProjectFormatError("File is too large");
  return importProjectJson(await file.text());
}

export async function exportPdf(project: Project): Promise<boolean> {
  const png = await renderPlanPng();
  if (!png) return false;
  markBackedUp();
  download(await buildPlanPdf(project, png, PX_PER_FT), `${slug(project.name)}.pdf`);
  return true;
}

export function exportDxf(project: Project): void {
  const floor = project.floors.find((f) => f.id === project.activeFloorId) ?? project.floors[0];
  download(new Blob([floorToDxf(floor)], { type: "application/dxf" }), `${slug(project.name)}-${slug(floor.name)}.dxf`);
}

export function exportScheduleCsv(project: Project): void {
  download(new Blob([scheduleCsv(project)], { type: "text/csv" }), `${slug(project.name)}-schedule.csv`);
}

export function exportWiringCsv(project: Project): void {
  download(new Blob([wiringCsv(project.floors)], { type: "text/csv" }), `${slug(project.name)}-wiring.csv`);
}

/** Copy a link that contains the whole plan. Returns the link, or null when the plan is too big for a URL. */
export async function copyShareLink(project: Project): Promise<string | null> {
  const fragment = await encodeShareFragment(project);
  if (fragment.length > MAX_SHARE_LENGTH) return null;
  const link = `${location.origin}${location.pathname}${fragment}`;
  await navigator.clipboard.writeText(link);
  return link;
}
