import { createHash } from "node:crypto";
import { ENTITIES, planNotifications, cleanParam, describePlans, describeShift, dayLabel, dayInTz, renderTemplate,
  type NotifyPrefs, type PlannedMessage, type StoredRecord } from "@cloudops/core";
import type { Repo, RepoCtx } from "./repo.js";
import { HttpError } from "./http.js";
import { WhatsAppError, type WhatsAppSender } from "./whatsapp.js";

const P = ENTITIES.NotificationPreference;
const L = ENTITIES.NotificationLog;
const CATCH_UP_MS = 30 * 60_000;

export interface NotifierDeps {
  /** Resolves the WhatsApp sender, or null when no credentials are stored yet. */
  sender: () => Promise<WhatsAppSender | null>;
  now?: () => Date;
}

const logId = (key: string) => `n-${createHash("sha256").update(key).digest("hex").slice(0, 32)}`;
const maskNumber = (n?: string) => (n ? `${n.slice(0, 3)}••••••${n.slice(-3)}` : null);

export function createNotifier(repo: Repo, deps: NotifierDeps) {
  const now = deps.now ?? (() => new Date());

  async function context(ownerId: string) {
    const [prefsList, shifts, tasks] = await Promise.all([
      repo.list(P, ownerId, { limit: 1 }),
      repo.listAll(ENTITIES.RosterShift, ownerId),
      repo.listAll(ENTITIES.Task, ownerId),
    ]);
    const prefs = (prefsList.items[0] ?? {}) as StoredRecord & NotifyPrefs & { whatsappNumber?: string; whatsappOptInAt?: string | null; dailyLimit?: number; maxRetries?: number };
    const plans = tasks.filter((t) => t.dueDate).map((t) => ({ ...t, id: t.id, title: String(t.title) }));
    return { prefs, shifts: shifts as never[], plans: plans as never[] };
  }

  async function sentToday(ownerId: string, at: Date, tz: string) {
    const today = dayInTz(at, tz);
    const recent = await repo.list(L, ownerId, { limit: 100 });
    return recent.items.filter((l) => l.status === "sent" && dayInTz(new Date(String(l.updatedAt)), tz) === today).length;
  }

  /** Records a message once (by key), then sends it. Returns what happened. */
  async function deliver(ctx: RepoCtx, msg: PlannedMessage, prefs: Awaited<ReturnType<typeof context>>["prefs"], sender: WhatsAppSender | null, limitLeft: () => boolean) {
    const id = logId(msg.key);
    let rec: StoredRecord | null = null;
    try { rec = await repo.get(L, ctx.ownerId, id); } catch (e) { if ((e as HttpError).status !== 404) throw e; }
    const maxRetries = prefs.maxRetries ?? 3;
    if (rec) {
      const retry = rec.status === "failed" && (rec.tags as string[] | undefined)?.includes("retryable") && Number(rec.attempts) < maxRetries + 1;
      if (!retry) return "skipped";
    } else {
      try {
        rec = await repo.create(L, ctx, {
          type: msg.type, channel: "whatsapp", idempotencyKey: msg.key, status: "queued", attempts: 0,
          message: msg.text.slice(0, 1500), scheduledFor: msg.fireAt.toISOString(), template: msg.template,
        }, { id });
      } catch (e) {
        if ((e as HttpError).status === 409) return "skipped"; // another run claimed it
        throw e;
      }
    }
    const finish = (fields: Record<string, unknown>) => repo.saveServerFields(L, ctx, rec!, fields, "notify");

    if (!prefs.whatsappNumber || !prefs.whatsappOptInAt) { await finish({ status: "suppressed", failureReason: "No WhatsApp number saved, or opt-in not given." }); return "suppressed"; }
    if (!sender) { await finish({ status: "suppressed", failureReason: "WhatsApp isn't connected yet. Add the credentials to turn on sending." }); return "suppressed"; }
    if (!limitLeft()) { await finish({ status: "suppressed", failureReason: `Daily limit of ${prefs.dailyLimit ?? 8} messages reached.` }); return "suppressed"; }

    try {
      const { messageId } = await sender.sendTemplate(prefs.whatsappNumber, msg.template, msg.params);
      await finish({ status: "sent", attempts: Number(rec!.attempts ?? 0) + 1, provider: "meta_cloud", providerMessageId: messageId, failureReason: undefined, tags: [] });
      return "sent";
    } catch (e) {
      const retryable = e instanceof WhatsAppError ? e.retryable : true;
      await finish({ status: "failed", attempts: Number(rec!.attempts ?? 0) + 1, failureReason: (e as Error).message.slice(0, 500), tags: retryable ? ["retryable"] : [] });
      return "failed";
    }
  }

  /** One scheduler tick: sends everything due in the last 30 minutes that hasn't gone out. */
  async function run(ownerId: string, requestId: string) {
    const at = now();
    const ctx: RepoCtx = { ownerId, actor: "notifier", requestId };
    const c = await context(ownerId);
    const due = planNotifications({ from: new Date(at.getTime() - CATCH_UP_MS), to: at, prefs: c.prefs, shifts: c.shifts, plans: c.plans });
    const summary = { due: due.length, sent: 0, skipped: 0, suppressed: 0, failed: 0 };
    if (!due.length) return summary;
    const sender = await deps.sender();
    let used = await sentToday(ownerId, at, c.prefs.timezone || "Asia/Kolkata");
    const limit = c.prefs.dailyLimit ?? 8;
    for (const msg of due) {
      const r = await deliver(ctx, msg, c.prefs, sender, () => used < limit);
      if (r === "sent") used++;
      summary[r]++;
    }
    return summary;
  }

  /** What will be sent in the next `hours`, for the settings screen. */
  async function upcoming(ownerId: string, hours = 48) {
    const at = now();
    const c = await context(ownerId);
    const list = planNotifications({ from: at, to: new Date(at.getTime() + hours * 3600_000), prefs: c.prefs, shifts: c.shifts, plans: c.plans });
    return { items: list.map((m) => ({ key: m.key, type: m.type, fireAt: m.fireAt.toISOString(), text: m.text })) };
  }

  async function status(ownerId: string) {
    const c = await context(ownerId);
    const sender = await deps.sender();
    return {
      connected: !!sender,
      number: maskNumber(c.prefs.whatsappNumber),
      optedIn: !!c.prefs.whatsappOptInAt,
      paused: !!c.prefs.paused,
      hasSettings: !!c.prefs.id,
    };
  }

  /** Sends tomorrow's (or today's) briefing right now, to check the setup end to end. */
  async function test(ownerId: string, requestId: string) {
    const at = now();
    const c = await context(ownerId);
    const tz = c.prefs.timezone || "Asia/Kolkata";
    const today = dayInTz(at, tz);
    const subject = (c.prefs.briefingFor ?? "tomorrow") === "tomorrow" ? dayInTz(new Date(at.getTime() + 86_400_000), tz) : today;
    const shift = (c.shifts as Array<{ date: string }>).find((s) => s.date === subject);
    const params = [dayLabel(subject), describeShift(shift as never), describePlans(c.plans, subject)].map((p) => cleanParam(p));
    const msg: PlannedMessage = { key: `test:${at.toISOString()}`, type: "daily_briefing", template: "daily_briefing", params, text: renderTemplate("daily_briefing", params), fireAt: at };
    const sender = await deps.sender();
    const result = await deliver({ ownerId, actor: ownerId, requestId }, msg, { ...c.prefs, dailyLimit: 1000 }, sender, () => true);
    const log = await repo.get(L, ownerId, logId(msg.key));
    return { result, text: msg.text, status: log.status, failureReason: log.failureReason ?? null };
  }

  return { run, upcoming, status, test };
}
export type Notifier = ReturnType<typeof createNotifier>;
