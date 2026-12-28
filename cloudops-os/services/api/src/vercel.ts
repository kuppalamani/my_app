/**
 * Backend for the Vercel + Neon deployment. The same owner and public handlers that run on AWS
 * Lambda run here inside Next.js route handlers, over Postgres instead of DynamoDB.
 */
import { randomUUID } from "node:crypto";
import type { APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import { ensureSchema, pgDb, pgliteDb, type SqlDb } from "./lib/sql.js";
import { pgDoc, purgeExpired } from "./lib/pg-doc.js";
import { createRepo } from "./lib/repo.js";
import { createLearning } from "./lib/learning.js";
import { createNotifier } from "./lib/notifier.js";
import { createWhatsApp, parseWhatsAppSecret } from "./lib/whatsapp.js";
import { createFinOps, type CostSource } from "./lib/finops.js";
import { makeOwnerHandler } from "./api/owner-api.js";
import { makePublicHandler } from "./api/public-api.js";
import { youtubeFromKey } from "./api/youtube-guard.js";
import { logger } from "./lib/log.js";
import { hitLimit } from "./lib/rate-limit.js";

export { pgliteDb, pgDb, type SqlDb };
export { createStore, type Store } from "./lib/store.js";
export { HttpError } from "./lib/http.js";
export type { CostSource };
export type ApiResult = APIGatewayProxyStructuredResultV2;

export interface BackendConfig {
  db: SqlDb;
  /** YouTube Data API key; empty turns import off (videos can still be added by hand). */
  youtubeKey?: string;
  turnstileSecret?: string;
  /** WhatsApp JSON config (token, phoneNumberId, …); empty means messages are logged, not sent. */
  whatsappConfig?: string;
  /** AWS Cost Explorer reader; undefined means FinOps shows how to connect. */
  costSource?: CostSource;
}

export interface OwnerRequest {
  ownerId: string;
  method: string;
  path: string; // "/v1/..."
  query: Record<string, string>;
  body?: string;
  headers: Record<string, string>;
}

export function createBackend(cfg: BackendConfig) {
  const ready = () => ensureSchema(cfg.db);
  const doc = pgDoc(cfg.db, ready);
  const repo = createRepo(doc as never, "items");
  const learning = createLearning(repo, { youtube: youtubeFromKey(async () => cfg.youtubeKey?.trim() ?? "") });
  const wa = parseWhatsAppSecret(cfg.whatsappConfig);
  const notifier = createNotifier(repo, { sender: async () => (wa ? createWhatsApp(wa) : null) });
  const finops = createFinOps(repo, cfg.costSource);
  const owner = makeOwnerHandler(repo, learning, notifier, finops);
  const pub = makePublicHandler(doc as never, "items", { turnstileSecret: async () => cfg.turnstileSecret || undefined });

  return {
    repo,
    ready,

    /** The caller has already verified the session belongs to the owner. */
    owner(req: OwnerRequest) {
      const requestId = randomUUID();
      return owner({
        rawPath: req.path,
        queryStringParameters: Object.keys(req.query).length ? req.query : undefined,
        headers: { ...req.headers, "x-correlation-id": req.headers["x-correlation-id"] ?? requestId },
        body: req.body, isBase64Encoded: false,
        requestContext: {
          requestId, http: { method: req.method },
          authorizer: { jwt: { claims: { sub: req.ownerId, "cognito:groups": "[owner]" }, scopes: [] } },
        },
      } as never);
    },

    public(routeKey: "GET /public/portfolio" | "POST /public/contact", req: { body?: string; ip: string; headers: Record<string, string> }): Promise<ApiResult> {
      return pub({
        routeKey, body: req.body, isBase64Encoded: false, headers: req.headers,
        requestContext: { requestId: randomUUID(), http: { method: routeKey.split(" ")[0], sourceIp: req.ip } },
      } as never) as Promise<ApiResult>;
    },

    /** Throws 429 after `max` calls in an hour from the same caller. */
    limit: async (who: string, max: number, message: string) => { await ready(); await hitLimit(doc as never, "items", who, max, message); },

    listPublic: async () => { await ready(); return repo.listPublic(); },

    /**
     * Scheduled work: due WhatsApp messages, the daily FinOps refresh (if turned on) and clearing
     * expired audit entries and rate-limit counters.
     */
    async scheduled(ownerId: string, jobs: { notify?: boolean; finops?: boolean; purge?: boolean }) {
      await ready();
      const requestId = `cron-${randomUUID()}`;
      const log = logger({ requestId, correlationId: requestId, route: "cron" });
      const out: Record<string, unknown> = {};
      if (jobs.notify) out.notify = await notifier.run(ownerId, requestId).catch((e) => ({ error: (e as Error).message }));
      if (jobs.finops) out.finops = await finops.scheduledRefresh(ownerId, requestId).catch((e) => ({ error: (e as Error).message }));
      if (jobs.purge) out.purged = await purgeExpired(cfg.db);
      log.info("cron_run", out);
      return out;
    },
  };
}
export type Backend = ReturnType<typeof createBackend>;
