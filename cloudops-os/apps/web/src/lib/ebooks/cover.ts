/**
 * eBook covers, generated from the book's details so no image upload is needed.
 * One SVG serves the workspace preview, the store and the EPUB; the PDF draws the same layout.
 */
export interface CoverInput { title: string; subtitle?: string; examCode?: string; certName?: string; authorName?: string; cover?: { style?: string; accent?: string; background?: string }; sample?: boolean }

export const COVER_W = 600, COVER_H = 900;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const hex = (v: string | undefined, d: string) => (v && /^#[0-9a-fA-F]{6}$/.test(v) ? v : d);

/** Greedy word wrap by character count (good enough for a cover title). */
export function wrapWords(text: string, max: number, maxLines = 5): string[] {
  const lines: string[] = [];
  let cur = "";
  for (const w of text.split(/\s+/).filter(Boolean)) {
    if ((cur + " " + w).trim().length > max && cur) { lines.push(cur); cur = w; } else cur = (cur + " " + w).trim();
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) { const keep = lines.slice(0, maxLines); keep[maxLines - 1] = `${keep[maxLines - 1]}…`; return keep; }
  return lines;
}

/** Light or dark text for a background colour. */
export function inkOn(bg: string) {
  const n = parseInt(bg.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6 ? "#0D1117" : "#F0F6FC";
}

export function coverLayout(c: CoverInput) {
  const bg = hex(c.cover?.background, "#0D1117"), accent = hex(c.cover?.accent, "#3FB950"), ink = inkOn(bg);
  const titleLines = wrapWords(c.title, c.title.length > 40 ? 16 : 14, 5);
  const size = titleLines.length > 3 ? 50 : 58;
  return { bg, accent, ink, accentInk: inkOn(accent), style: c.cover?.style ?? "band", titleLines, size };
}

export function coverSvg(c: CoverInput): string {
  const { bg, accent, ink, accentInk, style, titleLines, size } = coverLayout(c);
  const parts: string[] = [`<rect width="${COVER_W}" height="${COVER_H}" fill="${bg}"/>`];
  if (style === "grid") {
    for (let x = 0; x <= COVER_W; x += 40) parts.push(`<line x1="${x}" y1="0" x2="${x}" y2="${COVER_H}" stroke="${accent}" stroke-opacity=".12"/>`);
    for (let y = 0; y <= COVER_H; y += 40) parts.push(`<line x1="0" y1="${y}" x2="${COVER_W}" y2="${y}" stroke="${accent}" stroke-opacity=".12"/>`);
    parts.push(`<rect x="0" y="0" width="14" height="${COVER_H}" fill="${accent}"/>`);
  } else if (style === "terminal") {
    parts.push(`<rect x="40" y="60" width="520" height="56" rx="10" fill="${accent}" fill-opacity=".14"/>`);
    ["#FF5F57", "#FEBC2E", "#28C840"].forEach((f, i) => parts.push(`<circle cx="${70 + i * 24}" cy="88" r="7" fill="${f}"/>`));
    parts.push(`<text x="150" y="95" font-family="Menlo, Consolas, monospace" font-size="20" fill="${accent}">$ study --exam ${esc(c.examCode ?? "aws")}</text>`);
  } else {
    parts.push(`<rect x="0" y="560" width="${COVER_W}" height="170" fill="${accent}"/>`);
  }
  const titleTop = style === "terminal" ? 220 : 170;
  titleLines.forEach((l, i) => parts.push(`<text x="48" y="${titleTop + i * size * 1.08}" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="${size}" fill="${ink}">${esc(l)}</text>`));
  const subY = titleTop + titleLines.length * size * 1.08 + 18;
  if (c.subtitle) wrapWords(c.subtitle, 34, 2).forEach((l, i) => parts.push(`<text x="48" y="${subY + i * 30}" font-family="Helvetica, Arial, sans-serif" font-size="24" fill="${ink}" fill-opacity=".8">${esc(l)}</text>`));
  const codeY = style === "band" ? 668 : 680;
  if (c.examCode) parts.push(`<text x="48" y="${codeY}" font-family="Menlo, Consolas, monospace" font-weight="700" font-size="64" fill="${style === "band" ? accentInk : accent}">${esc(c.examCode)}</text>`);
  if (c.certName) wrapWords(c.certName, 44, 2).forEach((l, i) => parts.push(`<text x="48" y="${codeY + 40 + i * 24}" font-family="Helvetica, Arial, sans-serif" font-size="19" fill="${style === "band" ? accentInk : ink}" fill-opacity=".85">${esc(l)}</text>`));
  if (c.authorName) parts.push(`<text x="48" y="${COVER_H - 48}" font-family="Helvetica, Arial, sans-serif" font-size="22" fill="${ink}">${esc(c.authorName)}</text>`);
  if (c.sample) parts.push(`<rect x="${COVER_W - 210}" y="${COVER_H - 80}" width="170" height="44" rx="22" fill="${accent}"/><text x="${COVER_W - 125}" y="${COVER_H - 51}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="18" fill="${accentInk}">FREE SAMPLE</text>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${COVER_W} ${COVER_H}" width="${COVER_W}" height="${COVER_H}">${parts.join("")}</svg>`;
}

export const coverDataUrl = (c: CoverInput) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(coverSvg(c))}`;
