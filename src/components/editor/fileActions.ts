import { renderPlanPng } from "@/components/canvas/stageRegistry";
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
