import { ftToDisplay, areaFtToDisplay } from "@/lib/units";
import { floorSchedule } from "./schedule";
import type { Project } from "@/lib/types";

/**
 * A4 landscape sheet: plan image, title block (name, floor, date, area, scale note) and a north arrow.
 * jsPDF is loaded on demand so it never weighs on the first paint.
 */
export async function buildPlanPdf(project: Project, planPng: Blob, pixelsPerFoot: number): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 10;
  const titleH = 22;

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(planPng);
  });
  const dims = await new Promise<{ w: number; h: number }>((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => resolve({ w: 4, h: 3 });
    img.src = dataUrl;
  });
  const boxW = pageW - margin * 2;
  const boxH = pageH - margin * 2 - titleH;
  const ratio = Math.min(boxW / dims.w, boxH / dims.h);
  const w = dims.w * ratio;
  const h = dims.h * ratio;
  doc.setDrawColor(60);
  doc.rect(margin, margin, boxW, boxH);
  doc.addImage(dataUrl, "PNG", margin + (boxW - w) / 2, margin + (boxH - h) / 2, w, h);

  const floor = project.floors.find((f) => f.id === project.activeFloorId) ?? project.floors[0];
  const schedule = floorSchedule(floor);
  const y0 = pageH - margin - titleH;
  doc.rect(margin, y0, boxW, titleH);
  doc.setFont("helvetica", "bold").setFontSize(14).text(project.name, margin + 4, y0 + 8);
  doc.setFont("helvetica", "normal").setFontSize(9);
  doc.text(`${floor.name}  ·  ${floor.rooms.length} rooms  ·  ${areaFtToDisplay(schedule.totalSqFt, project.unit)}`, margin + 4, y0 + 14);
  doc.text(`Drawn ${new Date().toLocaleDateString()}  ·  ${ftToDisplay(1, "ft")} = ${pixelsPerFoot}px on screen; check dimensions before building`, margin + 4, y0 + 19);
  doc.text("Generated with HomeSketch India", pageW - margin - 4, y0 + 19, { align: "right" });

  // north arrow
  const cx = pageW - margin - 14;
  const cy = y0 + 9;
  const a = (project.northAngle * Math.PI) / 180;
  const tip = { x: cx + Math.sin(a) * 7, y: cy - Math.cos(a) * 7 };
  doc.circle(cx, cy, 7);
  doc.setFillColor(30, 30, 30).triangle(tip.x, tip.y, cx + Math.cos(a) * 2.5, cy + Math.sin(a) * 2.5, cx - Math.cos(a) * 2.5, cy - Math.sin(a) * 2.5, "F");
  doc.setFontSize(8).text("N", tip.x + Math.sin(a) * 2.5 - 0.8, tip.y - Math.cos(a) * 2.5 + 1);
  return doc.output("blob");
}
