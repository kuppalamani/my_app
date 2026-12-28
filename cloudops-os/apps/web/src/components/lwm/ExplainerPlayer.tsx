"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { stepMs, type Explainer, type ExplainerNode } from "@cloudops/core";

const SIZE = { wide: { W: 164, H: 66, t: 16, s: 13 }, tall: { W: 174, H: 80, t: 20, s: 15.5 } };
type Pt = { x: number; y: number };

/** Wide screens read left to right; phones get the same diagram turned to read top to bottom. */
function layout(e: Explainer, tall: boolean) {
  const at = (n: ExplainerNode): Pt => (tall ? { x: 90 + n.row * 182, y: 46 + n.col * 124 } : { x: 100 + n.col * 226, y: 52 + n.row * 104 });
  const cols = Math.max(...e.nodes.map((n) => n.col)), rows = Math.max(...e.nodes.map((n) => n.row));
  return { at, w: tall ? 180 + 182 * rows : 200 + cols * 226, h: tall ? 92 + cols * 124 : 104 + rows * 104 };
}
/** Trims a line to the edge of both boxes. */
function trim(a: Pt, b: Pt, W: number, H: number): [Pt, Pt] {
  const dx = b.x - a.x, dy = b.y - a.y;
  const cut = Math.min(dx ? (W / 2 + 7) / Math.abs(dx) : Infinity, dy ? (H / 2 + 7) / Math.abs(dy) : Infinity, 0.45);
  return [{ x: a.x + dx * cut, y: a.y + dy * cut }, { x: b.x - dx * cut, y: b.y - dy * cut }];
}

function Diagram({ e, i, tall, playing }: { e: Explainer; i: number; tall: boolean; playing: boolean }) {
  const { at, w, h } = layout(e, tall);
  const { W, H, t, s } = SIZE[tall ? "tall" : "wide"];
  const step = e.steps[i]!;
  const byId = new Map(e.nodes.map((n) => [n.id, n]));
  const path = step.path ? trim(at(byId.get(step.path[0]!)!), at(byId.get(step.path[1]!)!), W, H) : null;
  const mark = `ex-${e.key}-${tall ? "t" : "w"}`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Diagram: ${e.nodes.map((n) => n.label).join(", ")}. Step ${i + 1}: ${step.title}`} className={tall ? "mx-auto w-full max-w-[420px] sm:hidden" : "hidden w-full sm:block"}>
      <defs>
        {[["", "var(--ex-line)"], ["-on", "var(--ex-on)"]].map(([k, c]) => <marker key={k} id={mark + k} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1 1l8 4-8 4" fill="none" stroke={c} strokeWidth="1.8" /></marker>)}
      </defs>
      {e.edges.map(([a, b]) => {
        const [p, q] = trim(at(byId.get(a)!), at(byId.get(b)!), W, H);
        const on = step.path?.[0] === a && step.path?.[1] === b;
        return <line key={a + b} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={on ? "var(--ex-on)" : "var(--ex-line)"} strokeWidth={on ? 3 : 2} markerEnd={`url(#${mark}${on ? "-on" : ""})`} className="ex-t" />;
      })}
      {e.nodes.map((n) => {
        const { x, y } = at(n), on = step.focus.includes(n.id), down = step.down?.includes(n.id);
        return (
          <g key={n.id} className="ex-t" opacity={on || down ? 1 : 0.55}>
            <rect x={x - W / 2} y={y - H / 2} width={W} height={H} rx="14" className="ex-t" fill={down ? "var(--ex-bad-bg)" : on ? "var(--ex-on-bg)" : "var(--lw-card)"} stroke={down ? "var(--ex-bad)" : on ? "var(--ex-on)" : "var(--lw-line-strong)"} strokeWidth={on || down ? 2.5 : 1.5} strokeDasharray={down ? "6 5" : undefined} />
            <text x={x} y={n.sub || down ? y - 4 : y + 5} textAnchor="middle" fontSize={t} fontWeight="600" fill="var(--lw-ink)">{n.label}</text>
            {(n.sub || down) && <text x={x} y={y + s + 3} textAnchor="middle" fontSize={s} fill={down ? "var(--ex-bad)" : "var(--lw-muted)"} fontWeight={down ? 600 : 400}>{down ? "✕ failed" : n.sub}</text>}
          </g>
        );
      })}
      {path && playing && (
        <circle key={i} r="7" fill="var(--lw-orange)" stroke="var(--lw-card)" strokeWidth="2.5" className="ex-dot">
          <animateMotion dur="1.5s" repeatCount="indefinite" path={`M${path[0].x} ${path[0].y}L${path[1].x} ${path[1].y}`} />
        </circle>
      )}
    </svg>
  );
}

/** Plays a short animated explanation with captions, and speech from the visitor's own browser if they want it. */
export function ExplainerPlayer({ explainer: e }: { explainer: Explainer }) {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [voice, setVoice] = useState(false);
  const [canSpeak, setCanSpeak] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const step = e.steps[i]!, last = i === e.steps.length - 1;
  const go = useCallback((n: number) => { setI(Math.max(0, Math.min(e.steps.length - 1, n))); setEnded(false); }, [e.steps.length]);

  useEffect(() => { setCanSpeak("speechSynthesis" in window); return () => { if ("speechSynthesis" in window) window.speechSynthesis.cancel(); }; }, []);
  // One timer per step. With the voice on, the step ends when the sentence does.
  useEffect(() => {
    if (!playing) return;
    let live = true;
    const next = () => { if (!live) return; if (last) { setPlaying(false); setEnded(true); } else setI((n) => n + 1); };
    let t: ReturnType<typeof setTimeout>;
    if (voice && canSpeak) {
      const u = new SpeechSynthesisUtterance(`${step.title}. ${step.text}`);
      u.lang = "en-IN"; u.rate = speed;
      u.onend = () => { t = setTimeout(next, 350); };
      u.onerror = () => { if (live) t = setTimeout(next, stepMs(step) / speed); };
      window.speechSynthesis.cancel(); window.speechSynthesis.speak(u);
      const guard = setTimeout(next, (stepMs(step) * 3) / speed); // some browsers never report the end
      return () => { live = false; clearTimeout(t); clearTimeout(guard); window.speechSynthesis.cancel(); };
    }
    t = setTimeout(next, stepMs(step) / speed);
    return () => { live = false; clearTimeout(t); };
  }, [playing, i, speed, voice, canSpeak, last, step]);
  // Don't play to nobody.
  useEffect(() => {
    const stop = () => document.hidden && setPlaying(false);
    document.addEventListener("visibilitychange", stop);
    return () => document.removeEventListener("visibilitychange", stop);
  }, []);

  const toggle = () => { if (ended || (last && !playing)) go(0); setPlaying(!playing); };
  const onKey = (ev: React.KeyboardEvent) => {
    if (ev.key === "ArrowRight") { ev.preventDefault(); go(i + 1); } else if (ev.key === "ArrowLeft") { ev.preventDefault(); go(i - 1); }
  };
  const full = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void root.current?.requestFullscreen?.().catch(() => {}); };

  return (
    <div ref={root} className="ex" role="group" aria-label={`Visual explanation: ${e.title}`} onKeyDown={onKey}>
      <div className="ex-stage">
        <Diagram e={e} i={i} tall={false} playing={playing} /><Diagram e={e} i={i} tall playing={playing} />
      </div>
      <div className="ex-cap" aria-live={playing ? "off" : "polite"}>
        <p className="font-semibold">{i + 1}. {step.title}</p>
        <p className="mt-1 text-[var(--lw-muted)]">{step.text}</p>
      </div>
      <div className="flex gap-1.5 px-4" role="group" aria-label="Steps">
        {e.steps.map((s, n) => (
          <button key={s.title} type="button" onClick={() => go(n)} aria-label={`Step ${n + 1}: ${s.title}`} aria-current={n === i ? "step" : undefined} className="ex-seg">
            <span className="ex-bar">{n < i || (n === i && !playing) ? <i style={{ width: "100%" }} /> : n === i ? <i key={`${i}-${speed}`} className="ex-run" style={{ animationDuration: `${stepMs(s) / speed}ms` }} /> : null}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 px-4 pb-4 pt-1">
        <button type="button" className="lw-btn lw-btn-primary" onClick={toggle}>{playing ? "Pause" : ended || last ? "Watch again" : i ? "Continue" : "Play"}</button>
        <button type="button" className="lw-btn lw-btn-quiet" onClick={() => go(i - 1)} disabled={i === 0} aria-label="Previous step">←</button>
        <button type="button" className="lw-btn lw-btn-quiet" onClick={() => go(i + 1)} disabled={last} aria-label="Next step">→</button>
        <span className="ml-auto flex flex-wrap gap-2">
          {canSpeak && <button type="button" className="lw-btn lw-btn-quiet" aria-pressed={voice} onClick={() => setVoice(!voice)}>{voice ? "Voice on" : "Voice off"}</button>}
          <button type="button" className="lw-btn lw-btn-quiet tabular-nums" onClick={() => setSpeed(speed === 1 ? 1.5 : speed === 1.5 ? 0.75 : 1)} aria-label={`Speed ${speed} times. Change speed`}>{speed}×</button>
          <button type="button" className="lw-btn lw-btn-quiet hidden sm:inline-flex" onClick={full}>Full screen</button>
        </span>
      </div>
    </div>
  );
}
