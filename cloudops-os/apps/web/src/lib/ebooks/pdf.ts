import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type RGB } from "pdf-lib";
import { BOOK_DISCLAIMER, CHAPTER_KIND_LABEL, parseBlocks, parseInline, type ChapterKind, type Run } from "@cloudops/core";
import { COVER_H, COVER_W, coverLayout, wrapWords, type CoverInput } from "./cover";

export interface ExportBook extends CoverInput { id: string; slug: string; currentVersion?: string; examCheckedAt?: string; authorBio?: string; description?: string }
export interface ExportChapter { title: string; kind?: string; body?: string; questions?: Array<{ prompt: string; options: Array<{ text: string; correct?: boolean }>; explanation?: string }> }

/* 6 × 9 inch trade paperback page. */
const W = 432, H = 648, ML = 54, MR = 54, MT = 64, MB = 62;
const TEXT_W = W - ML - MR;
const LETTERS = "ABCDEFGH";

/** The standard PDF fonts only cover Windows-1252; map what we can and drop the rest. */
const MAP: Record<string, string> = { "→": "->", "←": "<-", "↔": "<->", "✓": "v", "✗": "x", "≈": "~", "≤": "<=", "≥": ">=", "─": "-", "━": "-", "│": "|", "┃": "|", "▶": ">", "▲": "^", "▼": "v", "\t": "    ", "−": "-", "′": "'", "″": '"', "\u00a0": " ", "\u202f": " " };
const WINANSI_EXTRA = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");
export function winAnsi(s: string): string {
  let out = "";
  for (const ch of s) {
    if (MAP[ch] != null) { out += MAP[ch]; continue; }
    if (/[┌┐└┘├┤┬┴┼╭╮╯╰]/.test(ch)) { out += "+"; continue; }
    const c = ch.codePointAt(0)!;
    if (c === 10 || (c >= 32 && c < 127) || (c >= 160 && c <= 255) || WINANSI_EXTRA.has(ch)) out += ch;
    else if (c >= 0x1f000 || (c >= 0x2600 && c <= 0x27bf)) continue; // emoji and symbols
    else out += "?";
  }
  return out;
}

type Fonts = { reg: PDFFont; bold: PDFFont; mono: PDFFont; ital: PDFFont; monoBold: PDFFont };
const hexRgb = (h: string): RGB => { const n = parseInt(h.slice(1), 16); return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
const INK = rgb(0.1, 0.11, 0.13), MUTED = rgb(0.42, 0.45, 0.5), RULE = rgb(0.85, 0.87, 0.9), CODE_BG = rgb(0.95, 0.96, 0.97);

class Writer {
  page!: PDFPage;
  y = 0;
  pages: PDFPage[] = [];
  constructor(public doc: PDFDocument, public f: Fonts, public header: string, public accent: RGB) {}
  newPage() { this.page = this.doc.addPage([W, H]); this.pages.push(this.page); this.y = H - MT; return this.page; }
  ensure(h: number) { if (this.y - h < MB) this.newPage(); }
  /** Word-wraps styled runs across lines; returns nothing, moves the cursor. */
  runs(runs: Run[], size: number, opts: { indent?: number; prefix?: string; lead?: number; color?: RGB } = {}) {
    const indent = opts.indent ?? 0, lead = opts.lead ?? size * 1.45, color = opts.color ?? INK;
    const font = (s: Run["style"]) => (s === "bold" ? this.f.bold : s === "code" ? this.f.mono : this.f.reg);
    // Each word remembers whether a space came before it, so "**bold**:" stays glued to its colon.
    const words: Array<{ t: string; s: Run["style"]; sp: boolean }> = [];
    let pendingSpace = false;
    for (const r of runs) {
      const t = winAnsi(r.text);
      for (const m of t.matchAll(/(\s*)(\S+)/g)) { words.push({ t: m[2]!, s: r.style, sp: words.length > 0 && (pendingSpace || m[1]!.length > 0) }); pendingSpace = false; }
      if (/\s$/.test(t)) pendingSpace = true;
    }
    const max = TEXT_W - indent;
    let line: typeof words = [], width = 0;
    const space = this.f.reg.widthOfTextAtSize(" ", size);
    const flush = (first: boolean) => {
      this.ensure(lead);
      let x = ML + indent;
      if (first && opts.prefix) this.page.drawText(opts.prefix, { x: ML + indent - this.f.reg.widthOfTextAtSize(opts.prefix, size) - 4, y: this.y - size, size, font: this.f.reg, color });
      line.forEach((w, i) => {
        const fnt = font(w.s), sz = w.s === "code" ? size * 0.92 : size;
        if (i > 0 && w.sp) x += space;
        this.page.drawText(w.t, { x, y: this.y - size, size: sz, font: fnt, color });
        x += fnt.widthOfTextAtSize(w.t, sz);
      });
      this.y -= lead; line = []; width = 0;
    };
    let first = true;
    for (const w of words) {
      const fnt = font(w.s), ww = fnt.widthOfTextAtSize(w.t, w.s === "code" ? size * 0.92 : size);
      if (line.length && width + space + ww > max) { flush(first); first = false; }
      if (ww > max) { // a single very long token (URL): break it by characters
        let chunk = "";
        for (const ch of w.t) { if (fnt.widthOfTextAtSize(chunk + ch, size) > max) { line.push({ t: chunk, s: w.s, sp: false }); flush(first); first = false; chunk = ""; } chunk += ch; }
        line.push({ t: chunk, s: w.s, sp: false }); width = fnt.widthOfTextAtSize(chunk, size); continue;
      }
      width += (line.length && w.sp ? space : 0) + ww; line.push(w);
    }
    if (line.length) flush(first);
  }
  text(t: string, size: number, opts: { indent?: number; bold?: boolean; color?: RGB; lead?: number } = {}) { this.runs([{ text: t, style: opts.bold ? "bold" : "plain" }], size, opts); }
  code(t: string) {
    const size = 7.8, lead = 10.4, perLine = Math.floor((TEXT_W - 16) / (size * 0.6));
    const lines = winAnsi(t).split("\n").flatMap((l) => (l.length ? l.match(new RegExp(`.{1,${perLine}}`, "g"))! : [""]));
    let i = 0;
    while (i < lines.length) {
      this.ensure(lead * 2 + 8);
      const room = Math.max(1, Math.floor((this.y - MB - 8) / lead));
      const chunk = lines.slice(i, i + room);
      const h = chunk.length * lead + 10;
      this.page.drawRectangle({ x: ML, y: this.y - h, width: TEXT_W, height: h, color: CODE_BG });
      chunk.forEach((l, j) => this.page.drawText(l, { x: ML + 8, y: this.y - 7 - (j + 1) * lead + 2, size, font: this.f.mono, color: INK }));
      this.y -= h + 8; i += chunk.length;
      if (i < lines.length) this.newPage();
    }
  }
  gap(h: number) { this.y -= h; }
}

function drawCover(page: PDFPage, b: ExportBook, f: Fonts) {
  const L = coverLayout(b), s = W / COVER_W, toY = (y: number) => H - y * s;
  const bg = hexRgb(L.bg), accent = hexRgb(L.accent), ink = hexRgb(L.ink), aInk = hexRgb(L.accentInk);
  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: bg });
  if (L.style === "grid") {
    for (let x = 0; x <= COVER_W; x += 40) page.drawLine({ start: { x: x * s, y: 0 }, end: { x: x * s, y: H }, color: accent, opacity: 0.12, thickness: 0.6 });
    for (let y = 0; y <= COVER_H; y += 40) page.drawLine({ start: { x: 0, y: toY(y) }, end: { x: W, y: toY(y) }, color: accent, opacity: 0.12, thickness: 0.6 });
    page.drawRectangle({ x: 0, y: 0, width: 14 * s, height: H, color: accent });
  } else if (L.style === "terminal") {
    page.drawRectangle({ x: 40 * s, y: toY(116), width: 520 * s, height: 56 * s, color: accent, opacity: 0.14 });
    ["#FF5F57", "#FEBC2E", "#28C840"].forEach((c, i) => page.drawCircle({ x: (70 + i * 24) * s, y: toY(88), size: 7 * s, color: hexRgb(c) }));
    page.drawText(winAnsi(`$ study --exam ${b.examCode ?? "aws"}`), { x: 150 * s, y: toY(95), size: 20 * s, font: f.mono, color: accent });
  } else page.drawRectangle({ x: 0, y: toY(730), width: W, height: 170 * s, color: accent });
  const top = L.style === "terminal" ? 220 : 170;
  L.titleLines.forEach((l, i) => page.drawText(winAnsi(l), { x: 48 * s, y: toY(top + i * L.size * 1.08), size: L.size * s, font: f.bold, color: ink }));
  const subY = top + L.titleLines.length * L.size * 1.08 + 18;
  if (b.subtitle) wrapWords(b.subtitle, 34, 2).forEach((l, i) => page.drawText(winAnsi(l), { x: 48 * s, y: toY(subY + i * 30), size: 24 * s, font: f.reg, color: ink, opacity: 0.85 }));
  const codeY = L.style === "band" ? 668 : 680;
  if (b.examCode) page.drawText(winAnsi(b.examCode), { x: 48 * s, y: toY(codeY), size: 64 * s, font: f.monoBold, color: L.style === "band" ? aInk : accent });
  if (b.certName) wrapWords(b.certName, 44, 2).forEach((l, i) => page.drawText(winAnsi(l), { x: 48 * s, y: toY(codeY + 40 + i * 24), size: 19 * s, font: f.reg, color: L.style === "band" ? aInk : ink }));
  if (b.authorName) page.drawText(winAnsi(b.authorName), { x: 48 * s, y: toY(COVER_H - 48), size: 22 * s, font: f.reg, color: ink });
  if (b.sample) {
    page.drawRectangle({ x: (COVER_W - 210) * s, y: toY(COVER_H - 36), width: 170 * s, height: 44 * s, color: accent });
    const t = "FREE SAMPLE", sz = 18 * s;
    page.drawText(t, { x: (COVER_W - 125) * s - f.bold.widthOfTextAtSize(t, sz) / 2, y: toY(COVER_H - 51), size: sz, font: f.bold, color: aInk });
  }
}

export async function buildPdf(book: ExportBook, chapters: ExportChapter[], opts: { sample?: boolean } = {}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(book.title + (opts.sample ? " (free sample)" : ""));
  if (book.authorName) doc.setAuthor(book.authorName);
  doc.setSubject(book.certName ?? book.title);
  doc.setCreator("Learn with Mani");
  const f: Fonts = { reg: await doc.embedFont(StandardFonts.Helvetica), bold: await doc.embedFont(StandardFonts.HelveticaBold), mono: await doc.embedFont(StandardFonts.Courier), ital: await doc.embedFont(StandardFonts.HelveticaOblique), monoBold: await doc.embedFont(StandardFonts.CourierBold) };
  const accent = hexRgb(coverLayout(book).accent);
  const w = new Writer(doc, f, book.title, accent);

  drawCover(w.newPage(), { ...book, sample: opts.sample }, f);

  // Copyright and disclaimer page.
  w.newPage();
  w.gap(140);
  w.text(book.title, 15, { bold: true });
  if (book.subtitle) w.text(book.subtitle, 10, { color: MUTED });
  w.gap(14);
  const facts = [
    book.authorName && `Author: ${book.authorName}`,
    book.currentVersion && `Edition: version ${book.currentVersion}`,
    book.examCode && `Exam: ${book.certName ?? ""} (${book.examCode})`,
    book.examCheckedAt && `Exam objectives last checked: ${book.examCheckedAt}`,
    `© ${new Date().getFullYear()} ${book.authorName ?? "the author"}. All rights reserved.`,
  ].filter(Boolean) as string[];
  for (const x of facts) w.text(x, 9, { color: MUTED });
  w.gap(14);
  w.text(BOOK_DISCLAIMER, 9, { color: MUTED });
  if (opts.sample) { w.gap(10); w.text("This free sample contains selected chapters only.", 9, { bold: true }); }

  // Chapters, then the contents pages are inserted in front once page numbers are known.
  const starts: Array<{ title: string; kind: string; page: number }> = [];
  for (const [n, c] of chapters.entries()) {
    w.newPage();
    starts.push({ title: c.title, kind: c.kind ?? "chapter", page: w.pages.length });
    w.text(`${CHAPTER_KIND_LABEL[(c.kind ?? "chapter") as ChapterKind] ?? "Chapter"} ${n + 1}`.toUpperCase(), 8, { bold: true, color: accent });
    w.gap(4);
    w.text(c.title, 20, { bold: true, lead: 25 });
    w.page.drawLine({ start: { x: ML, y: w.y - 4 }, end: { x: ML + 40, y: w.y - 4 }, color: accent, thickness: 2 });
    w.gap(18);
    for (const b of parseBlocks(c.body ?? "")) {
      if (b.type === "h2") { w.ensure(40); w.gap(8); w.text(b.text, 13, { bold: true, lead: 18 }); w.gap(3); }
      else if (b.type === "h3") { w.ensure(30); w.gap(4); w.text(b.text, 11, { bold: true }); }
      else if (b.type === "p") { w.runs(parseInline(b.text), 10); w.gap(6); }
      else if (b.type === "ul" || b.type === "ol") { b.items.forEach((it, i) => w.runs(parseInline(it), 10, { indent: 16, prefix: b.type === "ul" ? "•" : `${i + 1}.` })); w.gap(6); }
      else w.code((b as { text: string }).text);
    }
    const qs = c.questions ?? [];
    if (qs.length) {
      w.gap(6);
      qs.forEach((q, i) => {
        w.ensure(60);
        const [ctx, prompt] = q.prompt.includes("\n\n") ? [q.prompt.split("\n\n").slice(0, -1).join("\n\n"), q.prompt.split("\n\n").at(-1)!] : ["", q.prompt];
        if (ctx) w.runs(parseInline(ctx), 9.5, { indent: 16, color: MUTED });
        w.runs(parseInline(prompt), 10, { indent: 16, prefix: `${i + 1}.` });
        q.options.forEach((o, j) => w.runs(parseInline(o.text), 10, { indent: 32, prefix: `${LETTERS[j]}.` }));
        w.gap(8);
      });
      w.newPage();
      w.text("Answers and explanations", 14, { bold: true, lead: 20 });
      w.gap(6);
      qs.forEach((q, i) => {
        const ans = q.options.map((o, j) => (o.correct ? LETTERS[j] : "")).filter(Boolean).join(", ");
        w.runs([{ text: `${i + 1}. `, style: "bold" }, { text: ans || "-", style: "bold" }, ...(q.explanation ? [{ text: `  ${q.explanation}`, style: "plain" as const }] : [])], 9.5, { indent: 0 });
        w.gap(4);
      });
    }
  }

  // Contents.
  const tocLines = starts.length + 3;
  const perPage = Math.floor((H - MT - MB - 50) / 18);
  const tocPages = Math.max(1, Math.ceil(tocLines / perPage));
  for (let p = 0; p < tocPages; p++) {
    const page = doc.insertPage(2 + p, [W, H]);
    let y = H - MT;
    if (p === 0) { page.drawText("Contents", { x: ML, y: y - 20, size: 20, font: f.bold, color: INK }); y -= 50; }
    for (const s of starts.slice(p * perPage, (p + 1) * perPage)) {
      const num = String(s.page + tocPages), title = winAnsi(s.title);
      const maxW = TEXT_W - 40;
      let t = title; while (f.reg.widthOfTextAtSize(t, 10.5) > maxW && t.length > 4) t = t.slice(0, -2);
      if (t !== title) t = `${t.trimEnd()}…`;
      page.drawText(t, { x: ML, y: y - 12, size: 10.5, font: f.reg, color: INK });
      page.drawText(num, { x: W - MR - f.reg.widthOfTextAtSize(num, 10.5), y: y - 12, size: 10.5, font: f.reg, color: MUTED });
      page.drawLine({ start: { x: ML, y: y - 16 }, end: { x: W - MR, y: y - 16 }, color: RULE, thickness: 0.4 });
      y -= 18;
    }
  }

  // Running header and page numbers (not on the cover).
  const all = doc.getPages();
  all.forEach((pg, i) => {
    if (i === 0) return;
    const n = String(i + 1);
    pg.drawText(n, { x: W / 2 - f.reg.widthOfTextAtSize(n, 8) / 2, y: 30, size: 8, font: f.reg, color: MUTED });
    if (i > 1) {
      let h = winAnsi(book.title); while (f.ital.widthOfTextAtSize(h, 7.5) > TEXT_W && h.length > 4) h = h.slice(0, -2);
      pg.drawText(h, { x: ML, y: H - 36, size: 7.5, font: f.ital, color: MUTED });
    }
  });
  return doc.save();
}
