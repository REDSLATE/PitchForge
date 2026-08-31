// Client-side branded PDF export using jsPDF.
// Free-tier behavior renders the diagonal "PitchForge" watermark; the paid
// (Pro) behavior passes `watermark: false` and exports clean.

import { jsPDF } from "jspdf";
import type { Proposal } from "./types";
import { lineItemPrice, proposalTotal } from "./types";

const BRAND = "#4f46e5"; // indigo-600
const INK = "#111827"; // gray-900
const MUTED = "#6b7280"; // gray-500
const LIGHT = "#eef2ff"; // brand-50

export interface PdfExportOptions {
  watermark?: boolean;
  studioName?: string;
}

export function exportProposalPdf(proposal: Proposal, opts: PdfExportOptions = {}) {
  const watermark = opts.watermark !== false; // default: free-tier watermark on
  const studioName = opts.studioName?.trim() || "PitchForge";

  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 48;
  const contentW = pageW - margin * 2;
  let y = 0;

  // --- Header band ---
  doc.setFillColor(...hexToRgb(BRAND));
  doc.rect(0, 0, pageW, 70, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.text("PitchForge", margin, 46);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(226, 232, 255);
  doc.text(proposal.title, pageW - margin, 40, { align: "right" });
  doc.text(
    new Date(proposal.createdAt).toLocaleDateString(),
    pageW - margin,
    54,
    { align: "right" }
  );

  y = 96;

  // --- Title ---
  doc.setTextColor(...hexToRgb(INK));
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(proposal.title, margin, y);
  y += 12;

  // --- Meta row: timeline ---
  if (proposal.timeline) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(...hexToRgb(MUTED));
    doc.text(`Timeline:  ${proposal.timeline}`, margin, y);
    y += 26;
  }

  // --- Scope section ---
  if (proposal.scope.length) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(...hexToRgb(BRAND));
    doc.text("Scope of work", margin, y);
    y += 6;
    doc.setDrawColor(...hexToRgb(BRAND));
    doc.setLineWidth(1.2);
    doc.line(margin, y, pageW - margin, y);
    y += 18;

    doc.setTextColor(...hexToRgb(INK));
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    for (const s of proposal.scope) {
      const lines = wrapText(doc, s.description || "", 46);
      const blockH = 14 + lines.length * 13;
      if (y + blockH > pageH - 90) {
        y = addFooter(doc, pageW, pageH, margin, watermark, studioName);
      }
      doc.text(s.title, margin, y);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...hexToRgb(MUTED));
      doc.setFontSize(9.5);
      for (const ln of lines) {
        y += 13;
        doc.text(ln, margin + 14, y);
      }
      y += 20;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.setTextColor(...hexToRgb(INK));
    }
  }

  // --- Pricing section ---
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(...hexToRgb(BRAND));
  y += 6;
  doc.text("Estimate", margin, y);
  y += 6;
  doc.setDrawColor(...hexToRgb(BRAND));
  doc.setLineWidth(1.2);
  doc.line(margin, y, pageW - margin, y);
  y += 20;

  // Column headers
  doc.setFontSize(8.5);
  doc.setTextColor(...hexToRgb(MUTED));
  doc.text("Item", margin, y);
  doc.text("Rate", pageW - margin - 140, y, { align: "right" });
  doc.text("Amount", pageW - margin, y, { align: "right" });
  y += 14;

  doc.setTextColor(...hexToRgb(INK));
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  for (const item of proposal.items) {
    const amount = lineItemPrice(item);
    const rateLabel =
      item.type === "hourly"
        ? `${item.hours ?? 0} hr × $${item.rate}/hr`
        : `$ ${item.rate} ${(item.qty ?? 1) > 1 ? `× ${item.qty}` : ""}`;
    const lines = wrapText(doc, item.name, 40);
    let blockH = lines.length * 13 + 6;
    if (y + blockH > pageH - 120) {
      y = addFooter(doc, pageW, pageH, margin, watermark, studioName);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(...hexToRgb(INK));
    }
    doc.text(lines[0], margin, y);
    if (lines.length > 1) {
      doc.setFontSize(8.5);
      doc.setTextColor(...hexToRgb(MUTED));
      for (let i = 1; i < lines.length; i++) {
        y += 13;
        doc.text(lines[i], margin, y);
      }
      doc.setFontSize(10);
      doc.setTextColor(...hexToRgb(INK));
    }
    doc.text(rateLabel, pageW - margin - 140, y, { align: "right" });
    doc.text(`$${amount.toLocaleString()}`, pageW - margin, y, {
      align: "right",
    });
    y += 22;
  }

  // Total
  const total = proposalTotal(proposal);
  if (y > pageH - 140) {
    y = addFooter(doc, pageW, pageH, margin, watermark, studioName);
  }
  doc.setFillColor(...hexToRgb(LIGHT));
  doc.roundedRect(margin, y - 12, contentW, 30, 4, 4, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(...hexToRgb(INK));
  doc.text("Total", margin, y + 8);
  doc.setTextColor(...hexToRgb(BRAND));
  doc.text(`$${total.toLocaleString()}`, pageW - margin, y + 8, {
    align: "right",
  });
  y += 48;

  addFooter(doc, pageW, pageH, margin, watermark, studioName, y);

  doc.save(
    `${(proposal.title || "proposal").replace(/[^\w]+/g, "-").toLowerCase()}.pdf`
  );
}

/** Draws the watermark + footer; returns the y position for the next page. */
function addFooter(
  doc: jsPDF,
  pageW: number,
  pageH: number,
  margin: number,
  watermark: boolean,
  studioName: string,
  cursorY?: number
): number {
  void cursorY;
  if (watermark) {
    const brand = doc.getFillColor();
    doc.saveGraphicsState();
    doc.setGState(new (doc as unknown as { GState: any }).GState({ opacity: 0.08 }));
    doc.setTextColor(...hexToRgb(BRAND));
    doc.setFont("helvetica", "bold");
    doc.setFontSize(46);
    doc.text("PitchForge", pageW / 2, pageH / 2, {
      align: "center",
      angle: 30,
    });
    doc.restoreGraphicsState();
    try {
      doc.setFillColor(brand as any);
    } catch {
      /* ignore */
    }
  }

  doc.setDrawColor(...hexToRgb("#e5e7eb"));
  doc.setLineWidth(0.8);
  doc.line(margin, pageH - 44, pageW - margin, pageH - 44);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...hexToRgb(MUTED));
  doc.text(`Prepared with ${studioName}`, margin, pageH - 30);
  const p = (doc as unknown as { getNumberOfPages(): number }).getNumberOfPages();
  doc.text(`Page ${p}`, pageW - margin, pageH - 30, { align: "right" });
  return pageH - 40;
}

function wrapText(_doc: jsPDF, text: string, maxChars: number): string[] {
  if (!text) return [""];
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    if ((line + " " + w).trim().length > maxChars) {
      if (line) lines.push(line.trim());
      line = w;
    } else {
      line = (line + " " + w).trim();
    }
  }
  if (line) lines.push(line.trim());
  return lines.length ? lines : [""];
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
