// Text-based (ATS-readable) PDF from the CV/cover-letter Markdown, with clickable links.
// pdf-lib's standard fonts cover Latin text only, so Arabic documents stay Word-only (hasArabic).
import { PDFDocument, StandardFonts, rgb, PDFName, PDFString } from "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm";
import { URL_RE } from "./docx.js";

const NAVY = rgb(0.016, 0.2, 0.38), GOLD = rgb(0.92, 0.67, 0.25), INK = rgb(0.07, 0.07, 0.07);
const A4 = [595.28, 841.89], M = 50;

export const hasArabic = (s) => /[\u0600-\u06FF]/.test(s || "");
// Keep characters the WinAnsi standard fonts can draw.
const safe = (s) => String(s).replace(/[\u2010-\u2015]/g, "-").replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"')
  .replace(/\u2022/g, "-").replace(/\u2026/g, "...").replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "");

export async function markdownToPdf(md, { linkMap = null, footer = "" } = {}) {
  const doc = await PDFDocument.create();
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let page = doc.addPage(A4), y = A4[1] - M;
  const width = A4[0] - 2 * M;

  const newPageIfNeeded = (h) => { if (y - h < M + 20) { page = doc.addPage(A4); y = A4[1] - M; } };
  const link = (x, yy, w, h, url) => {
    const annot = doc.context.obj({ Type: "Annot", Subtype: "Link", Rect: [x, yy - 2, x + w, yy + h], Border: [0, 0, 0],
      A: { Type: "Action", S: "URI", URI: PDFString.of(url) } });
    const ref = doc.context.register(annot);
    const annots = page.node.lookup(PDFName.of("Annots"));
    if (annots) annots.push(ref); else page.node.set(PDFName.of("Annots"), doc.context.obj([ref]));
  };

  // Draws one paragraph with word wrap; URLs become links (through linkMap when tracking).
  function para(text, { font = reg, size = 10.5, color = INK, indent = 0, gap = 3 } = {}) {
    const words = safe(text).split(/\s+/).filter(Boolean);
    const lh = size * 1.35;
    let line = [];
    const flush = () => {
      if (!line.length) return;
      newPageIfNeeded(lh);
      let x = M + indent;
      for (const w of line) {
        const ww = font.widthOfTextAtSize(w, size);
        const isUrl = new RegExp("^" + URL_RE.source + "$").test(w.replace(/[.,;)]+$/, ""));
        page.drawText(w, { x, y: y - size, size, font, color: isUrl ? NAVY : color });
        if (isUrl) {
          const raw = w.replace(/[.,;)]+$/, "");
          const target = (linkMap && linkMap[raw]) || (/^https?:/i.test(raw) ? raw : "https://" + raw);
          link(x, y - size, font.widthOfTextAtSize(raw, size), size, target);
        }
        x += ww + font.widthOfTextAtSize(" ", size);
      }
      y -= lh; line = [];
    };
    for (const w of words) {
      const test = [...line, w].join(" ");
      if (font.widthOfTextAtSize(test, size) > width - indent && line.length) flush();
      line.push(w);
    }
    flush();
    y -= gap;
  }

  for (const raw of String(md || "").split(/\r?\n/)) {
    const line = raw.replace(/\*\*(.+?)\*\*/g, "$1").replace(/^\*(.+)\*$/, "$1");
    const h = line.match(/^(#{1,3})\s+(.*)$/);
    const li = line.match(/^\s*[-*\u2022]\s+(.*)$/);
    if (h && h[1].length === 1) { para(h[2], { font: bold, size: 18, color: NAVY, gap: 2 }); continue; }
    if (h && h[1].length === 2) {
      y -= 6; newPageIfNeeded(30);
      para(h[2], { font: bold, size: 12.5, color: NAVY, gap: 0 });
      page.drawLine({ start: { x: M, y: y + 1 }, end: { x: A4[0] - M, y: y + 1 }, thickness: 0.8, color: GOLD });
      y -= 5; continue;
    }
    if (h) { para(h[2], { font: bold, size: 11, gap: 1 }); continue; }
    if (li) { newPageIfNeeded(14); page.drawText("-", { x: M + 4, y: y - 10.5, size: 10.5, font: reg, color: INK }); para(li[1], { indent: 14, gap: 1 }); continue; }
    if (line.trim()) para(line); else y -= 4;
  }
  if (footer) {
    for (const p of doc.getPages()) p.drawText(safe(footer), { x: M, y: 24, size: 7.5, font: reg, color: rgb(0.45, 0.45, 0.45) });
  }
  return new Blob([await doc.save()], { type: "application/pdf" });
}
