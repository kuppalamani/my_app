"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { answerFromDashboard, type AssistantReply } from "@cloudops/core";
import { dashboardQuery } from "@/lib/dashboard-query";
import { Icon } from "./icons";
import { Mark } from "./Mark";

type Msg = { id: number; from: "you" | "app"; at: string; reply: AssistantReply; search?: string };

/** "open roster", "go to finops": jump straight there. */
const PLACES: Array<[RegExp, string, string]> = [
  [/account|profile|security|password|settings/i, "/app/account", "Account"], [/prompt/i, "/app/prompts", "Prompts"], [/brand/i, "/app/brands", "Brands"],
  [/order|sales/i, "/app/ebooks/orders", "Book orders"], [/intake|import/i, "/app/ebooks/intake", "Question intake"], [/book/i, "/app/ebooks", "eBooks"],
  [/academy|lesson|quiz|lab/i, "/app/academy", "Academy"], [/learn/i, "/app/learning", "Learning"], [/interview/i, "/app/interviews", "Interview vault"],
  [/social|post/i, "/app/social", "Social studio"], [/creator|character/i, "/app/creator", "Creator studio"], [/roster|shift/i, "/app/roster", "Roster"],
  [/goal|task/i, "/app/goals", "Goals"], [/work|incident/i, "/app/work", "Work log"], [/project/i, "/app/projects", "Projects"], [/cost|finops|aws/i, "/app/finops", "FinOps"],
  [/alert|notif/i, "/app/notifications", "Alerts"], [/dashboard|home/i, "/app", "Dashboard"],
];
const ASKS = ["What should I do next?", "How is my learning?", "Next shift?", "AWS spend?"];
const clock = () => new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

export function Assistant({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const q = useQuery(dashboardQuery);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [intro, setIntro] = useState(true);
  const next = useRef(1);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { if (msgs.length) end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [msgs]);

  const d = q.data?.data;
  const add = (from: Msg["from"], reply: AssistantReply, search?: string) => setMsgs((m) => [...m, { id: next.current++, from, at: clock(), reply, search }]);
  const ask = (raw: string) => {
    const s = raw.trim();
    if (!s) return;
    setText("");
    add("you", { text: s });
    const go = s.match(/^(?:open|go to|show|take me to)\s+(.+)/i);
    const place = go && PLACES.find(([re]) => re.test(go[1]!));
    if (place) { add("app", { text: `Opening ${place[2]}.` }); router.push(place[1]); return; }
    if (!d) { add("app", { text: q.isError ? "I can't reach your records right now. Try Refresh on the dashboard." : "Still loading your records. Ask again in a moment." }); return; }
    const r = answerFromDashboard(d, s);
    if (r) add("app", r);
    else add("app", { text: "I can only answer from your own records, and I don't have a rule for that. Search for it, or type “help” to see what I can answer." }, s);
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 bg-abyss p-4">
      <div className="ws-scroll -mr-2 grid min-h-0 flex-1 content-start gap-4 overflow-y-auto pr-2">
        {intro ? (
          <div className="relative rounded-2xl border border-signal/40 bg-m-blue-bg/60 p-4 pr-11">
            <p className="flex items-center gap-2 font-semibold"><span className="text-signal"><Icon name="spark" size={18} /></span>Mani assistant</p>
            <p className="mt-1 text-sm text-ink-muted">Ask about your shifts, goals, learning, content or costs. Answers come only from your own records.</p>
            <button type="button" onClick={() => setIntro(false)} aria-label="Hide introduction" className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-tint-strong"><Icon name="close" size={16} /></button>
          </div>
        ) : null}

        <section aria-label="Suggested next steps" className="flex gap-2.5">
          <span className="mt-0.5"><Mark size={30} /></span>
          <div className="grid min-w-0 flex-1 gap-2">
            <p className="text-xs text-ink-muted">Assistant · today</p>
            {q.isError ? <p className="ws-bubble p-3 text-sm text-danger-ink">Your records couldn&apos;t be loaded.</p> : !d ? <div className="skeleton h-28" /> : (
              <>
                <p className="ws-bubble p-3 text-sm">{d.recommendations[0]?.id === "clear" ? "You're all clear. Nothing is overdue and every goal is on track." : `Here ${d.recommendations.length === 1 ? "is" : "are"} the ${d.recommendations.length === 1 ? "one thing" : `${d.recommendations.length} things`} worth your time, most urgent first:`}</p>
                <ul className="ws-bubble grid divide-y divide-line px-3 text-sm">
                  {d.recommendations.map((r) => (
                    <li key={r.id}><Link href={r.href} className="group grid gap-0.5 py-2.5">
                      <span className="flex items-start gap-2 font-medium group-hover:text-signal"><span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: { urgent: "var(--color-m-red)", warn: "var(--color-m-amber)", good: "var(--color-m-green)", info: "var(--color-signal)" }[r.tone] }} />{r.title}</span>
                      <span className="pl-4 text-xs text-ink-muted">{r.detail}</span>
                    </Link></li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </section>

        <div aria-live="polite" className="grid gap-4">
          {msgs.map((m) => m.from === "you" ? (
            <div key={m.id} className="rise grid justify-items-end gap-1">
              <p className="text-xs text-ink-muted">You · {m.at}</p>
              <p className="max-w-[85%] rounded-2xl bg-signal px-3 py-2 text-sm text-midnight [overflow-wrap:anywhere]">{m.reply.text}</p>
            </div>
          ) : (
            <div key={m.id} className="rise flex gap-2.5">
              <span className="mt-0.5"><Mark size={30} /></span>
              <div className="grid min-w-0 flex-1 gap-1">
                <p className="text-xs text-ink-muted">Assistant · {m.at}</p>
                <div className="ws-bubble grid gap-2 p-3 text-sm">
                  <p>{m.reply.text}</p>
                  {!!m.reply.items?.length && <ul className="grid list-disc gap-1 pl-4 marker:text-ink-faint">{m.reply.items.map((x, i) => <li key={i}>{x}</li>)}</ul>}
                  {m.reply.link && <Link href={m.reply.link.href} className="font-semibold text-signal hover:underline">{m.reply.link.label} →</Link>}
                  {m.search && <button type="button" className="justify-self-start font-semibold text-signal hover:underline" onClick={() => window.dispatchEvent(new CustomEvent("open-command-palette", { detail: { q: m.search } }))}>Search “{m.search}”</button>}
                </div>
              </div>
            </div>
          ))}
          <div ref={end} />
        </div>
      </div>

      {!msgs.length && <div className="flex flex-wrap gap-1.5">{ASKS.map((a) => <button key={a} type="button" onClick={() => ask(a)} className="rounded-full border border-line-strong bg-midnight px-3 py-1.5 text-xs hover:border-signal hover:text-signal">{a}</button>)}</div>}

      <form onSubmit={(e) => { e.preventDefault(); ask(text); }} className="rounded-2xl border border-line bg-midnight focus-within:border-signal">
        <label htmlFor="ask" className="sr-only">Ask the assistant</label>
        <textarea id="ask" rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask about your work, or “open roster”…"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(text); } }}
          className="block w-full resize-none bg-transparent px-4 pt-3 text-sm outline-none focus-visible:outline-none placeholder:text-ink-faint" />
        <div className="flex items-center justify-between gap-2 border-t border-line p-2.5">
          <button type="button" onClick={onClose} className="rounded-lg px-2 py-1.5 text-xs text-ink-muted hover:bg-tint-strong hover:text-ink">Hide panel</button>
          <button className="btn btn-primary min-h-10 px-4 text-sm" disabled={!text.trim()}>Ask<Icon name="send" size={15} /></button>
        </div>
      </form>
    </div>
  );
}
