import { Fragment, type ReactNode } from "react";

/** Inline: **bold** and `code`. Everything is rendered as React text, never as HTML. */
function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0, m: RegExpExecArray | null, k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    out.push(t.startsWith("**") ? <strong key={k++}>{t.slice(2, -2)}</strong> : <code key={k++} className="ac-code">{t.slice(1, -1)}</code>);
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/**
 * A small, safe subset of Markdown for lessons and lab text: paragraphs, "- " bullets,
 * "1. " steps and ``` code blocks.
 */
export function Prose({ text, className = "" }: { text?: string; className?: string }) {
  if (!text?.trim()) return null;
  const blocks: ReactNode[] = [];
  const parts = text.replace(/\r\n/g, "\n").split(/^```[^\n]*\n?/m);
  parts.forEach((part, i) => {
    if (i % 2 === 1) { blocks.push(<div key={`c${i}`} className="ac-pre"><pre>{part.replace(/\n$/, "")}</pre></div>); return; }
    part.split(/\n{2,}/).forEach((para, j) => {
      const lines = para.split("\n").filter((l) => l.trim());
      if (!lines.length) return;
      const key = `${i}-${j}`;
      if (lines.every((l) => /^\s*-\s+/.test(l))) blocks.push(<ul key={key} className="ac-ul">{lines.map((l, n) => <li key={n}>{inline(l.replace(/^\s*-\s+/, ""))}</li>)}</ul>);
      else if (lines.every((l) => /^\s*\d+\.\s+/.test(l))) blocks.push(<ol key={key} className="ac-ol">{lines.map((l, n) => <li key={n}>{inline(l.replace(/^\s*\d+\.\s+/, ""))}</li>)}</ol>);
      else blocks.push(<p key={key}>{lines.map((l, n) => <Fragment key={n}>{n > 0 && <br />}{inline(l)}</Fragment>)}</p>);
    });
  });
  return <div className={`ac-prose ${className}`}>{blocks}</div>;
}
