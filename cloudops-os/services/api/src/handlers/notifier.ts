/**
 * Scheduled every 5 minutes by EventBridge Scheduler. Sends the WhatsApp messages that are due
 * (daily briefing, shift and plan reminders, roster nudge). Not reachable from API Gateway.
 */
import { randomUUID } from "node:crypto";
import { doc, TABLE } from "../lib/db.js";
import { createRepo } from "../lib/repo.js";
import { createNotifier } from "../lib/notifier.js";
import { whatsappFromSecret } from "../lib/whatsapp-secret.js";
import { logger } from "../lib/log.js";

const repo = createRepo(doc, TABLE);
const notifier = createNotifier(repo, { sender: whatsappFromSecret });

export const handler = async () => {
  const ownerId = process.env.OWNER_SUB;
  const requestId = `notify-${randomUUID()}`;
  const log = logger({ requestId, correlationId: requestId, route: "schedule notifier" });
  if (!ownerId) { log.error("notifier_misconfigured", { reason: "OWNER_SUB not set" }); return { ok: false }; }
  const started = Date.now();
  try {
    const summary = await notifier.run(ownerId, requestId);
    log.info("notifier_run", { ...summary, ms: Date.now() - started });
    return { ok: true, ...summary };
  } catch (e) {
    log.error("notifier_failed", { error: (e as Error).message });
    throw e; // let the scheduler's retry policy try again
  }
};
