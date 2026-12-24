import "server-only";
import { strToU8, zipSync, type Zippable } from "fflate";
import { BOOK_DISCLAIMER, CHAPTER_KIND_LABEL, parseBlocks, parseInline, type ChapterKind } from "@cloudops/core";
import { coverSvg } from "./cover";
import type { ExportBook, ExportChapter } from "./pdf";

const LETTERS = "ABCDEFGH";
// eslint-disable-next-line no-control-regex
const x = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
const inline = (t: string) => parseInline(t).map((r) => (r.style === "bold" ? `<strong>${x(r.text)}</strong>` : r.style === "code" ? `<code>${x(r.text)}</code>` : x(r.text))).join("");

function body(md: string) {
  return parseBlocks(md).map((b) => {
    if (b.type === "h2") return `<h2>${inline(b.text)}</h2>`;
    if (b.type === "h3") return `<h3>${inline(b.text)}</h3>`;
    if (b.type === "p") return `<p>${inline(b.text)}</p>`;
    if (b.type === "ul" || b.type === "ol") return `<${b.type}>${b.items.map((i) => `<li>${inline(i)}</li>`).join("")}</${b.type}>`;
    return `<pre><code>${x((b as { text: string }).text)}</code></pre>`;
  }).join("\n");
}

const page = (title: string, inner: string) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en" xml:lang="en">
<head><meta charset="UTF-8"/><title>${x(title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>
<body>${inner}</body></html>`;

const CSS = `body{font-family:serif;line-height:1.5;margin:0 4%}
h1{font-family:sans-serif;font-size:1.6em;margin:1.2em 0 .2em;line-height:1.2}
h2{font-family:sans-serif;font-size:1.2em;margin:1.4em 0 .4em}
h3{font-family:sans-serif;font-size:1em;margin:1.2em 0 .3em}
.kind{font-family:sans-serif;font-size:.75em;letter-spacing:.08em;text-transform:uppercase;color:#57606a;margin-top:2em}
pre{font-family:monospace;font-size:.8em;background:#f3f4f6;padding:.6em;white-space:pre-wrap;word-wrap:break-word}
code{font-family:monospace;font-size:.9em}
ol.q>li{margin-bottom:1em}
ol.opts{list-style-type:upper-alpha}
.ctx{color:#444;font-size:.95em}
.muted{color:#57606a;font-size:.9em}
.cover{text-align:center;margin:0;padding:0}
.cover img{max-width:100%;max-height:100vh}`;

export function buildEpub(book: ExportBook, chapters: ExportChapter[], opts: { sample?: boolean } = {}): Uint8Array {
  const id = `urn:uuid:${/^[0-9a-f-]{36}$/i.test(book.id) ? book.id : "00000000-0000-4000-8000-000000000000"}`;
  const title = book.title + (opts.sample ? " (free sample)" : "");
  const modified = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  const files: Zippable = {};
  files["mimetype"] = [strToU8("application/epub+zip"), { level: 0 }];
  files["META-INF/container.xml"] = strToU8(`<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`);
  files["OEBPS/style.css"] = strToU8(CSS);
  files["OEBPS/cover.svg"] = strToU8(coverSvg({ ...book, sample: opts.sample }));
  files["OEBPS/cover.xhtml"] = strToU8(page("Cover", `<div class="cover"><img src="cover.svg" alt="${x(title)}"/></div>`));
  const facts = [book.authorName && `Author: ${book.authorName}`, book.currentVersion && `Edition: version ${book.currentVersion}`, book.examCode && `Exam: ${book.certName ?? ""} (${book.examCode})`, book.examCheckedAt && `Exam objectives last checked: ${book.examCheckedAt}`]
    .filter(Boolean).map((t) => `<p class="muted">${x(t as string)}</p>`).join("");
  files["OEBPS/front.xhtml"] = strToU8(page("About this edition", `<h1>${x(book.title)}</h1>${book.subtitle ? `<p>${x(book.subtitle)}</p>` : ""}${facts}<p class="muted">© ${new Date().getFullYear()} ${x(book.authorName ?? "the author")}. All rights reserved.</p><p class="muted">${x(BOOK_DISCLAIMER)}</p>${opts.sample ? "<p><strong>This free sample contains selected chapters only.</strong></p>" : ""}`));

  chapters.forEach((c, i) => {
    const qs = c.questions ?? [];
    const questions = qs.length ? `<ol class="q">${qs.map((q) => {
      const parts = q.prompt.split("\n\n"); const prompt = parts.pop()!; const ctx = parts.join("\n\n");
      return `<li>${ctx ? `<p class="ctx">${inline(ctx)}</p>` : ""}<p>${inline(prompt)}</p><ol class="opts">${q.options.map((o) => `<li>${inline(o.text)}</li>`).join("")}</ol></li>`;
    }).join("")}</ol><h2>Answers and explanations</h2><ol>${qs.map((q) => `<li><strong>${q.options.map((o, j) => (o.correct ? LETTERS[j] : "")).filter(Boolean).join(", ") || "-"}</strong> ${x(q.explanation ?? "")}</li>`).join("")}</ol>` : "";
    files[`OEBPS/ch-${i + 1}.xhtml`] = strToU8(page(c.title, `<p class="kind">${x(CHAPTER_KIND_LABEL[(c.kind ?? "chapter") as ChapterKind] ?? "Chapter")} ${i + 1}</p><h1>${x(c.title)}</h1>${body(c.body ?? "")}${questions}`));
  });

  const nav = chapters.map((c, i) => `<li><a href="ch-${i + 1}.xhtml">${x(c.title)}</a></li>`).join("");
  files["OEBPS/nav.xhtml"] = strToU8(page("Contents", `<nav epub:type="toc" id="toc"><h1>Contents</h1><ol><li><a href="front.xhtml">About this edition</a></li>${nav}</ol></nav>`));
  files["OEBPS/toc.ncx"] = strToU8(`<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="${id}"/></head><docTitle><text>${x(title)}</text></docTitle><navMap>${chapters.map((c, i) => `<navPoint id="n${i + 1}" playOrder="${i + 1}"><navLabel><text>${x(c.title)}</text></navLabel><content src="ch-${i + 1}.xhtml"/></navPoint>`).join("")}</navMap></ncx>`);
  const items = chapters.map((_, i) => `<item id="ch${i + 1}" href="ch-${i + 1}.xhtml" media-type="application/xhtml+xml"/>`).join("");
  const spine = chapters.map((_, i) => `<itemref idref="ch${i + 1}"/>`).join("");
  files["OEBPS/content.opf"] = strToU8(`<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="en">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="bookid">${id}</dc:identifier><dc:title>${x(title)}</dc:title><dc:language>en</dc:language>
${book.authorName ? `<dc:creator>${x(book.authorName)}</dc:creator>` : ""}${book.description ? `<dc:description>${x(book.description)}</dc:description>` : ""}
<meta property="dcterms:modified">${modified}</meta><meta name="cover" content="cover-image"/>
</metadata>
<manifest>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
<item id="css" href="style.css" media-type="text/css"/>
<item id="cover-image" href="cover.svg" media-type="image/svg+xml" properties="cover-image"/>
<item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>
<item id="front" href="front.xhtml" media-type="application/xhtml+xml"/>
${items}
</manifest>
<spine toc="ncx"><itemref idref="cover" linear="no"/><itemref idref="front"/>${spine}</spine>
</package>`);
  return zipSync(files);
}
