"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { WHATSAPP_TEMPLATES } from "@cloudops/core";
import { api, type Rec } from "@/lib/api";
import { useToast } from "@/components/app/Toaster";

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
const DAYS = [["mon", "Monday"], ["tue", "Tuesday"], ["wed", "Wednesday"], ["thu", "Thursday"], ["fri", "Friday"], ["sat", "Saturday"], ["sun", "Sunday"]] as const;
const TYPE_LABEL: Record<string, string> = { daily_briefing: "Daily schedule", shift_reminder: "Shift reminder", plan_reminder: "Plan reminder", roster_upload: "Roster nudge" };
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" });

type Form = {
  whatsappNumber: string; optIn: boolean; paused: boolean;
  briefingEnabled: boolean; briefingTime: string; briefingFor: "today" | "tomorrow";
  shiftReminderMinutes: number; planReminderMinutes: number;
  rosterNudgeEnabled: boolean; rosterNudgeDay: string; rosterNudgeTime: string; dailyLimit: number;
};
const DEFAULTS: Form = {
  whatsappNumber: "", optIn: false, paused: false, briefingEnabled: true, briefingTime: "21:00", briefingFor: "tomorrow",
  shiftReminderMinutes: 60, planReminderMinutes: 30, rosterNudgeEnabled: true, rosterNudgeDay: "sat", rosterNudgeTime: "18:00", dailyLimit: 8,
};
const fromRec = (r?: Rec): Form => (r ? {
  ...DEFAULTS, ...Object.fromEntries(Object.keys(DEFAULTS).filter((k) => r[k] != null).map((k) => [k, r[k]])),
  whatsappNumber: r.whatsappNumber ?? "", optIn: !!r.whatsappOptInAt,
} : DEFAULTS);

function Toggle({ id, checked, onChange, label, hint }: { id: string; checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start justify-between gap-4">
      <span><span className="font-medium">{label}</span>{hint && <span className="block text-sm text-ink-muted">{hint}</span>}</span>
      <input id={id} type="checkbox" role="switch" className="mt-1 h-5 w-5 shrink-0 accent-[#f04a44]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function CopyText({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex items-start gap-2 rounded-lg bg-[#141414] p-3">
      <code className="min-w-0 flex-1 whitespace-pre-wrap break-words text-xs text-ink">{text}</code>
      <button type="button" className="shrink-0 text-xs text-signal underline" onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); } catch { /* clipboard blocked */ } }}>{done ? "Copied" : "Copy"}</button>
    </div>
  );
}

function SetupGuide({ connected }: { connected: boolean }) {
  return (
    <details className="glass-panel p-5" open={!connected}>
      <summary className="cursor-pointer font-display text-lg font-semibold">{connected ? "WhatsApp is connected. Setup steps" : "Finish WhatsApp setup (about 30 minutes, once)"}</summary>
      <ol className="mt-4 grid list-decimal gap-4 pl-5 text-sm">
        <li>
          <p className="font-medium">Create the sender in Meta.</p>
          <p className="text-ink-muted">At developers.facebook.com, create an app of type Business and add the WhatsApp product. Add a phone number for sending; it must be a number that isn&apos;t registered on the WhatsApp app (a spare SIM works). Your personal number only receives. Note the <strong className="text-ink">Phone number ID</strong>, then create a system user in Business Settings and generate a <strong className="text-ink">permanent access token</strong> with whatsapp_business_messaging permission.</p>
        </li>
        <li>
          <p className="font-medium">Create these three message templates in WhatsApp Manager.</p>
          <p className="text-ink-muted">Category: Utility. Language: English. Use exactly these names and body texts; approval usually takes minutes to a few hours.</p>
          <div className="mt-2 grid gap-2">
            {Object.entries(WHATSAPP_TEMPLATES).map(([name, t]) => (
              <div key={name}><p className="mb-1 text-xs text-ink-muted">Name: <span className="font-mono text-ink">{name}</span></p><CopyText text={t.body} /></div>
            ))}
          </div>
        </li>
        <li>
          <p className="font-medium">Store the credentials in AWS (never in the app or GitHub).</p>
          <CopyText text={`aws secretsmanager put-secret-value --region ap-south-1 \\\n  --secret-id cloudops-os-<env>/providers/whatsapp \\\n  --secret-string '{"token":"<permanent-token>","phoneNumberId":"<phone-number-id>"}'`} />
          <p className="mt-1 text-ink-muted">The app reads it within 5 minutes; no redeploy needed.</p>
        </li>
        <li>
          <p className="font-medium">Save your number below, tick the consent box, then press <strong className="text-ink">Send test message</strong>.</p>
          <p className="text-ink-muted">Each delivered message costs a small per-message utility fee charged by Meta, set by its INR rate card. Messages sent within 24 hours of you messaging the business number are free.</p>
        </li>
      </ol>
    </details>
  );
}

export function Notifications() {
  const qc = useQueryClient();
  const toast = useToast();
  const status = useQuery({ queryKey: ["notify-status"], queryFn: api.notifications.status });
  const prefs = useQuery({ queryKey: ["notify-prefs"], queryFn: () => api.list("notification-preferences", { limit: "1" }) });
  const upcoming = useQuery({ queryKey: ["notify-upcoming"], queryFn: () => api.notifications.upcoming(48) });
  const history = useQuery({ queryKey: ["notify-history"], queryFn: () => api.list("notification-log", { limit: "40" }) });
  const rec = prefs.data?.items[0];
  const [f, setF] = useState<Form>(DEFAULTS);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => { if (prefs.data) setF(fromRec(rec)); }, [prefs.data, rec]);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const refreshAll = () => Promise.all(["notify-status", "notify-prefs", "notify-upcoming", "notify-history"].map((k) => qc.invalidateQueries({ queryKey: [k] })));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    let number = f.whatsappNumber.replace(/[\s()-]/g, "");
    if (/^[6-9]\d{9}$/.test(number)) number = `+91${number}`; // a 10-digit Indian mobile number
    if (number && !/^\+[1-9]\d{7,14}$/.test(number)) return setErr("Enter the number with country code, for example +919876543210.");
    if (f.optIn && !number) return setErr("Add your WhatsApp number first.");
    setBusy(true); setErr(null);
    const { optIn, ...rest } = f;
    const data: Record<string, unknown> = { ...rest, whatsappNumber: number || undefined, whatsappOptInAt: optIn ? (rec?.whatsappOptInAt ?? new Date().toISOString()) : null, dailyLimit: Number(f.dailyLimit) };
    if (!data.whatsappNumber) delete data.whatsappNumber;
    try {
      if (rec) await api.update("notification-preferences", rec, data); else await api.create("notification-preferences", data);
      await refreshAll();
      toast({ kind: "ok", text: "Alert settings saved." });
    } catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };

  const test = async () => {
    setTesting(true); setTestResult(null);
    try {
      const r = await api.notifications.test();
      setTestResult(r.status === "sent" ? { ok: true, text: `Sent. Check WhatsApp for: “${r.text}”` } : { ok: false, text: `Not sent: ${(r.failureReason ?? r.status).replace(/\.$/, "")}. The message would have been: “${r.text}”` });
      await refreshAll();
    } catch (x) { setTestResult({ ok: false, text: errText(x) }); } finally { setTesting(false); }
  };

  const s = status.data;
  const logs = [...(history.data?.items ?? [])].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).slice(0, 30);

  return (
    <div>
      <p className="text-sm text-ink-muted">
        {s ? <>
          <span className={s.connected ? "text-ok" : "text-warn"}>{s.connected ? "WhatsApp connected" : "WhatsApp not connected yet"}</span>
          {s.number ? ` · sending to ${s.number}` : " · no number saved"}{s.paused ? " · paused" : ""}
        </> : "Checking…"}
      </p>
      <h1 className="text-4xl font-semibold">WhatsApp alerts</h1>
      <p className="mt-2 max-w-[65ch] text-ink-muted">Every day you get one message with your shift and plans, a reminder before each shift and timed plan, and a nudge if next week&apos;s roster isn&apos;t uploaded. All times are IST.</p>

      <div className="mt-6 grid gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="grid content-start gap-4">
          {s && <SetupGuide connected={s.connected} />}

          <form onSubmit={save} noValidate className="glass-panel grid gap-5 p-5">
            <h2 className="font-display text-lg font-semibold">Settings</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="n-num" className="mb-1 block text-sm text-ink-muted">Your WhatsApp number</label>
                <input id="n-num" className="field" inputMode="tel" placeholder="+919876543210" value={f.whatsappNumber} onChange={(e) => set("whatsappNumber", e.target.value)} />
              </div>
              <label className="flex items-start gap-3 self-end text-sm">
                <input type="checkbox" className="mt-1 h-4 w-4 accent-[#f04a44]" checked={f.optIn} onChange={(e) => set("optIn", e.target.checked)} />
                <span>I agree to receive these alerts on WhatsApp. I can turn them off here at any time.</span>
              </label>
            </div>

            <div className="grid gap-3 border-t border-[#1f1f1f] pt-4">
              <Toggle id="n-brief" checked={f.briefingEnabled} onChange={(v) => set("briefingEnabled", v)} label="Daily schedule message" hint="Which shift you're on and that day's plans." />
              {f.briefingEnabled && (
                <div className="grid grid-cols-2 gap-3">
                  <div><label htmlFor="n-btime" className="mb-1 block text-sm text-ink-muted">Send at</label><input id="n-btime" type="time" className="field" value={f.briefingTime} onChange={(e) => set("briefingTime", e.target.value)} /></div>
                  <div><label htmlFor="n-bfor" className="mb-1 block text-sm text-ink-muted">About</label>
                    <select id="n-bfor" className="field" value={f.briefingFor} onChange={(e) => set("briefingFor", e.target.value as Form["briefingFor"])}><option value="tomorrow">Tomorrow (evening before)</option><option value="today">Today (same morning)</option></select></div>
                </div>
              )}
            </div>

            <div className="grid gap-3 border-t border-[#1f1f1f] pt-4 sm:grid-cols-2">
              <div><label htmlFor="n-shift" className="mb-1 block text-sm text-ink-muted">Before each shift</label>
                <select id="n-shift" className="field" value={f.shiftReminderMinutes} onChange={(e) => set("shiftReminderMinutes", Number(e.target.value))}>
                  <option value={0}>No reminder</option><option value={30}>30 minutes before</option><option value={60}>1 hour before</option><option value={90}>1.5 hours before</option><option value={120}>2 hours before</option><option value={180}>3 hours before</option>
                </select></div>
              <div><label htmlFor="n-plan" className="mb-1 block text-sm text-ink-muted">Before timed plans</label>
                <select id="n-plan" className="field" value={f.planReminderMinutes} onChange={(e) => set("planReminderMinutes", Number(e.target.value))}>
                  <option value={0}>No reminder</option><option value={15}>15 minutes before</option><option value={30}>30 minutes before</option><option value={60}>1 hour before</option><option value={120}>2 hours before</option>
                </select></div>
              <p className="text-xs text-ink-faint sm:col-span-2">A single day or plan can override these from the roster calendar.</p>
            </div>

            <div className="grid gap-3 border-t border-[#1f1f1f] pt-4">
              <Toggle id="n-nudge" checked={f.rosterNudgeEnabled} onChange={(v) => set("rosterNudgeEnabled", v)} label="Remind me to upload next week's roster" hint="Only sent if next week is still empty." />
              {f.rosterNudgeEnabled && (
                <div className="grid grid-cols-2 gap-3">
                  <div><label htmlFor="n-nday" className="mb-1 block text-sm text-ink-muted">On</label><select id="n-nday" className="field" value={f.rosterNudgeDay} onChange={(e) => set("rosterNudgeDay", e.target.value)}>{DAYS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
                  <div><label htmlFor="n-ntime" className="mb-1 block text-sm text-ink-muted">At</label><input id="n-ntime" type="time" className="field" value={f.rosterNudgeTime} onChange={(e) => set("rosterNudgeTime", e.target.value)} /></div>
                </div>
              )}
            </div>

            <div className="grid gap-3 border-t border-[#1f1f1f] pt-4 sm:grid-cols-2">
              <div><label htmlFor="n-limit" className="mb-1 block text-sm text-ink-muted">Most messages per day</label><input id="n-limit" type="number" min={1} max={50} className="field" value={f.dailyLimit} onChange={(e) => set("dailyLimit", Number(e.target.value))} /></div>
              <div className="self-end"><Toggle id="n-pause" checked={f.paused} onChange={(v) => set("paused", v)} label="Pause all alerts" /></div>
            </div>

            {err && <p role="alert" className="text-sm text-[#ff9aa0]">{err}</p>}
            <div className="flex justify-end"><button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save settings"}</button></div>
          </form>
        </div>

        <aside className="grid content-start gap-4">
          <section className="glass-panel p-5" aria-labelledby="up-h">
            <div className="flex items-center justify-between gap-3">
              <h2 id="up-h" className="font-display text-lg font-semibold">Next 48 hours</h2>
              <button className="btn btn-accent" disabled={testing} onClick={test}>{testing ? "Sending…" : "Send test message"}</button>
            </div>
            {testResult && <p role="status" className={`mt-3 text-sm ${testResult.ok ? "text-ok" : "text-warn"}`}>{testResult.text}</p>}
            {upcoming.isLoading ? <div className="skeleton mt-4 h-40" /> : (upcoming.data?.items.length ?? 0) === 0 ? (
              <p className="mt-3 text-sm text-ink-muted">Nothing scheduled. Check your roster has the coming days and alerts aren&apos;t paused.</p>
            ) : (
              <ul className="mt-4 grid gap-3">{upcoming.data!.items.map((m) => (
                <li key={m.key}>
                  <p className="text-xs text-ink-muted">{when(m.fireAt)} · {TYPE_LABEL[m.type] ?? m.type}</p>
                  <p className="mt-1 rounded-xl rounded-tl-sm bg-[#12261c] px-3 py-2 text-sm text-[#e7f5ec]">{m.text}</p>
                </li>))}</ul>
            )}
          </section>

          <section className="glass-panel p-5" aria-labelledby="hist-h">
            <h2 id="hist-h" className="font-display text-lg font-semibold">Delivery history</h2>
            {history.isLoading ? <div className="skeleton mt-4 h-32" /> : logs.length === 0 ? <p className="mt-2 text-sm text-ink-muted">Nothing sent yet.</p> : (
              <ul className="mt-3 grid gap-2">{logs.map((l) => (
                <li key={l.id} className="border-b border-[#1a1a1a] pb-2 last:border-0">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-ink-muted">{when(String(l.updatedAt))} · {TYPE_LABEL[l.type] ?? l.type}</span>
                    <span className={l.status === "sent" || l.status === "delivered" || l.status === "read" ? "text-ok" : l.status === "failed" ? "text-[#ff9aa0]" : "text-warn"}>
                      {l.status === "sent" ? "Sent" : l.status === "failed" ? "Failed" : l.status === "suppressed" ? "Not sent" : l.status}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm">{l.message}</p>
                  {l.failureReason && <p className="mt-0.5 text-xs text-ink-faint">{l.failureReason}</p>}
                </li>))}</ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
