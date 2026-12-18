import { ftToDisplay, areaFtToDisplay } from "@/lib/units";
import { MOUNTING_NOTE, POINT_DEFS } from "@/lib/electrical/points";
import { floorSchedule } from "./schedule";
import type { Project } from "@/lib/types";

/** Rasterise one of the app's SVG symbols for the PDF. Resolves null if it cannot load, so a legend row just loses its icon. */
async function symbolPng(src: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 96;
      canvas.height = 96;
      const ctx = canvas.getContext("2d");
      if (!ctx) return resolve(null);
      const scale = Math.min(96 / img.naturalWidth, 96 / img.naturalHeight);
      const w = img.naturalWidth * scale;
      const h = img.naturalHeight * scale;
      ctx.drawImage(img, (96 - w) / 2, (96 - h) / 2, w, h);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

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
  const floor = project.floors.find((f) => f.id === project.activeFloorId) ?? project.floors[0];
  // An electrical legend takes a column on the right when the floor has wiring points.
  const legendKinds = POINT_DEFS.filter((d) => floor.furniture.some((p) => p.catalogId === d.catalogId));
  const legendW = legendKinds.length ? 58 : 0;
  const fullW = pageW - margin * 2;
  const boxW = fullW - (legendW ? legendW + 3 : 0);
  const boxH = pageH - margin * 2 - titleH;
  const ratio = Math.min(boxW / dims.w, boxH / dims.h);
  const w = dims.w * ratio;
  const h = dims.h * ratio;
  doc.setDrawColor(60);
  doc.rect(margin, margin, boxW, boxH);
  doc.addImage(dataUrl, "PNG", margin + (boxW - w) / 2, margin + (boxH - h) / 2, w, h);

  if (legendKinds.length) {
    const lx = margin + boxW + 3;
    doc.rect(lx, margin, legendW, boxH);
    doc.setFont("helvetica", "bold").setFontSize(9).text("Electrical legend", lx + 3, margin + 6);
    const icons = await Promise.all(legendKinds.map((d) => symbolPng(`/symbols/india/${d.catalogId}.svg`)));
    doc.setFont("helvetica", "normal").setFontSize(7.5);
    let y = margin + 12;
    legendKinds.forEach((d, i) => {
      const icon = icons[i];
      if (icon) doc.addImage(icon, "PNG", lx + 3, y - 3.6, 4.6, 4.6);
      doc.text(d.name.replace(/ \(.*\)$/, ""), lx + 10, y);
      y += 5.6;
    });
    doc.setFontSize(6.5);
    doc.setTextColor(90);
    doc.text(doc.splitTextToSize("Dotted arcs join a switch board to the lights and fans it controls. Placement is indicative.", legendW - 6), lx + 3, y + 3);
    doc.text(doc.splitTextToSize(MOUNTING_NOTE, legendW - 6), lx + 3, y + 14);
    doc.setTextColor(0);
  }

  const schedule = floorSchedule(floor);
  const y0 = pageH - margin - titleH;
  doc.rect(margin, y0, fullW, titleH);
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
