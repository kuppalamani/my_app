"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

type Node = { id: string; svc: string; label: string; x: number; y: number; icon: string | null; short: string };
const EDGES: Array<[string, string, boolean?]> = [
  ["users", "r53"], ["r53", "cf"], ["cf", "s3"], ["cf", "alb"], ["alb", "ec2a"], ["alb", "ec2b"], ["ec2a", "rds"], ["ec2b", "rds"], ["rds", "rds2", true], ["ec2a", "cw", true],
];
const TRACE: Array<[string, string]> = [
  ["users", "A visitor opens your site in a browser."],
  ["r53", "Route 53 answers the DNS lookup and points to CloudFront."],
  ["cf", "CloudFront serves cached images and scripts from S3, and forwards the page request."],
  ["alb", "The load balancer picks a healthy server in either Availability Zone."],
  ["ec2a", "An EC2 instance in the Auto Scaling group runs the app code."],
  ["rds", "The app reads from RDS. A standby in the second zone takes over if this one fails."],
  ["cw", "CloudWatch records latency and errors, and raises an alarm if they go wrong."],
];

export function ArchDiagram({ nodes, about }: { nodes: Node[]; about: Record<string, { name: string; what: string }> }) {
  const [sel, setSel] = useState<string>("alb");
  const [step, setStep] = useState(-1);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const at = new Map(nodes.map((n) => [n.id, n]));
  const playing = step >= 0;
  const active = playing ? TRACE[step]![0] : sel;
  const cur = at.get(active)!;
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const play = (i = 0) => {
    if (timer.current) clearTimeout(timer.current);
    if (i >= TRACE.length) { setStep(-1); return; }
    setStep(i);
    timer.current = setTimeout(() => play(i + 1), 2200);
  };
  const stop = () => { if (timer.current) clearTimeout(timer.current); setStep(-1); };
  const pathIds = TRACE.slice(0, step + 1).map((t) => t[0]);
  const onPath = (a: string, b: string) => playing && pathIds.includes(a) && pathIds.includes(b);
  const info = about[cur.svc];

  return (
    <div className="lw-arch">
      <div className="lw-arch-box" role="group" aria-label="Example AWS web application architecture. Choose a service to learn what it does.">
        <span className="lw-zone" style={{ left: "45%", top: "17%", width: "53%", height: "79%" }}><em>VPC</em></span>
        <span className="lw-zone lw-zone-az" style={{ left: "62%", top: "21%", width: "34%", height: "33%" }}><em><span className="lw-long">Availability Zone </span><span className="lw-short">AZ </span>A</em></span>
        <span className="lw-zone lw-zone-az" style={{ left: "62%", top: "58%", width: "34%", height: "35%" }}><em><span className="lw-long">Availability Zone </span><span className="lw-short">AZ </span>B</em></span>
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          {EDGES.map(([a, b, dash]) => {
            const p = at.get(a)!, q = at.get(b)!;
            return <line key={a + b} x1={p.x} y1={p.y} x2={q.x} y2={q.y} vectorEffect="non-scaling-stroke" strokeWidth={onPath(a, b) ? 3 : 1.5}
              stroke={onPath(a, b) ? "#FF9900" : "rgba(255,255,255,.35)"} strokeDasharray={dash ? "4 4" : undefined} />;
          })}
        </svg>
        {nodes.map((n) => (
          <button key={n.id} type="button" onClick={() => { stop(); setSel(n.id); }} aria-pressed={active === n.id}
            className={`lw-node ${active === n.id ? "lw-node-on" : ""} ${playing && pathIds.includes(n.id) ? "lw-node-seen" : ""}`} style={{ left: `${n.x}%`, top: `${n.y}%` }}>
            <span className="lw-node-ic">
              {n.icon
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={n.icon} alt="" width={34} height={34} />
                : n.id === "users" ? <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6" /></svg>
                  : <b>{n.short}</b>}
            </span>
            <span className="lw-node-l">{n.label}</span>
          </button>
        ))}
      </div>
      <div className="lw-arch-cap" aria-live="polite">
        <div className="min-w-0">
          {playing ? <>
            <p className="text-xs font-semibold text-[#FFB547]">Step {step + 1} of {TRACE.length}</p>
            <p className="mt-1 text-[15px] leading-snug text-white">{TRACE[step]![1]}</p>
          </> : <>
            <p className="text-sm font-semibold text-white">{info?.name ?? cur.label}</p>
            <p className="mt-1 text-[15px] leading-snug text-[#C9D4E5]">{info?.what ?? "The people using your application."}</p>
            {info && <Link href={`/academy/quiz?service=${encodeURIComponent(cur.short)}`} className="mt-1 inline-block text-sm font-semibold text-[#FFB547] hover:underline">Practise {cur.short} questions →</Link>}
          </>}
        </div>
        <button type="button" onClick={() => (playing ? stop() : play())} className="lw-btn lw-btn-ghost shrink-0">{playing ? "Stop" : "▶ Trace a request"}</button>
      </div>
    </div>
  );
}
