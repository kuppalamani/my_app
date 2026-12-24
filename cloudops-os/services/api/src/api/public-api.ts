import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { z } from "zod";
import { PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { randomUUID, createHash, timingSafeEqual } from "node:crypto";
import { createRepo } from "../lib/repo.js";
import { HttpError, json, parseBody, requestIds } from "../lib/http.js";
import { logger } from "../lib/log.js";
import { LAB_SOLUTION_FIELDS, stripAnswers } from "@cloudops/core";

type Doc = Parameters<typeof createRepo>[0];
type PublicEvent = Pick<APIGatewayProxyEventV2, "headers" | "requestContext" | "routeKey" | "body" | "isBase64Encoded">;

const Contact = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(200),
  message: z.string().trim().min(20, "Write at least 20 characters.").max(4000),
  website: z.string().max(0, "Leave this field empty.").optional(), // honeypot
  turnstileToken: z.string().min(10).max(4096),
}).strict();

const SPAM = /\b(casino|viagra|crypto\s+giveaway|seo\s+services|backlinks)\b/i;

/** Behind CloudFront the TCP source is an edge node; the viewer IP arrives as "ip:port". */
export function clientIp(event: Pick<APIGatewayProxyEventV2, "headers" | "requestContext">): string {
  const viewer = event.headers?.["cloudfront-viewer-address"];
  if (viewer) return viewer.replace(/:\d+$/, "").replace(/^\[|\]$/g, "");
  return event.requestContext.http.sourceIp;
}

/** Only requests that passed through our CloudFront + WAF carry this shared secret header. */
export function fromTrustedEdge(event: Pick<APIGatewayProxyEventV2, "headers">): boolean {
  const expected = process.env.ORIGIN_VERIFY_SECRET;
  if (!expected) return true; // local / not yet behind CloudFront
  const got = Buffer.from(event.headers?.["x-origin-verify"] ?? "");
  const want = Buffer.from(expected);
  return got.length === want.length && timingSafeEqual(got, want);
}

/**
 * Public API. Reads only the PUBLIC partition (published projections) and writes contact messages
 * and rate-limit counters, so even a bug here cannot read owner data.
 */
export function makePublicHandler(doc: Doc, table: string, deps: { turnstileSecret: () => Promise<string | undefined> }) {
  const repo = createRepo(doc, table);
  async function verifyTurnstile(token: string, ip: string): Promise<boolean> {
  const secret = await deps.turnstileSecret();
  if (!secret) return false;
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ secret, response: token, remoteip: ip }),
  });
  return ((await res.json()) as { success?: boolean }).success === true;
}

  async function rateLimit(ip: string, limitPerHour = 5) {
  const bucket = new Date().toISOString().slice(0, 13);
  const key = createHash("sha256").update(ip).digest("hex").slice(0, 32);
  try {
    await doc.send(new UpdateCommand({
      TableName: table, Key: { PK: `RATE#${key}`, SK: bucket },
      UpdateExpression: "ADD hits :one SET #ttl = :ttl",
      ConditionExpression: "attribute_not_exists(hits) OR hits < :max",
      ExpressionAttributeNames: { "#ttl": "ttl" },
      ExpressionAttributeValues: { ":one": 1, ":max": limitPerHour, ":ttl": Math.floor(Date.now() / 1000) + 7200 },
    }));
  } catch (e) {
    if ((e as Error).name === "ConditionalCheckFailedException")
      throw new HttpError(429, "rate_limited", "Too many messages from this network. Try again in an hour.");
    throw e;
  }
}

  const withoutAnswers = (i: Record<string, unknown>) => {
    if (i.entity === "QuizQuestion") return { ...stripAnswers(i as never), entity: i.entity };
    if (i.entity === "LabScenario") { const o = { ...i }; for (const k of LAB_SOLUTION_FIELDS) delete o[k]; return o; }
    return i;
  };

  return async (event: PublicEvent): Promise<APIGatewayProxyResultV2> => {
  const ids = requestIds(event);
  const log = logger({ ...ids, route: event.routeKey });
  try {
    if (event.routeKey === "GET /public/portfolio") {
      // Quiz answers and lab solutions never leave through this open endpoint; the website grades on its own server.
      const items = (await repo.listPublic()).map((i) => withoutAnswers(i as Record<string, unknown>));
      return json(200, { items }, { "cache-control": "public, max-age=60, s-maxage=300, stale-while-revalidate=600" });
    }
    if (event.routeKey === "POST /public/contact") {
      if (!fromTrustedEdge(event)) throw new HttpError(403, "forbidden", "Submit the form from the website.");
      const ip = clientIp(event);
      const parsed = Contact.safeParse(parseBody(event));
      if (!parsed.success)
        throw new HttpError(422, "validation_failed", "Some fields need attention.", parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })));
      await rateLimit(ip);
      if (!(await verifyTurnstile(parsed.data.turnstileToken, ip)))
        throw new HttpError(400, "bot_check_failed", "The bot check did not pass. Reload the page and try again.");
      const spam = SPAM.test(parsed.data.message) || (parsed.data.message.match(/https?:\/\//g)?.length ?? 0) > 3;
      const now = new Date().toISOString();
      await doc.send(new PutCommand({
        TableName: table,
        Item: { PK: "CONTACT", SK: `${now}#${randomUUID()}`, entity: "ContactMessage", name: parsed.data.name, email: parsed.data.email, message: parsed.data.message, spam, receivedAt: now },
      }));
      log.info("contact_received", { spam });
      return json(202, { received: true });
    }
    throw new HttpError(404, "not_found", "Not found.");
  } catch (e) {
    if (e instanceof HttpError) return json(e.status, { error: { code: e.code, message: e.message, details: e.details, requestId: ids.requestId } });
    log.error("unhandled_error", { err: (e as Error).message });
    return json(500, { error: { code: "internal", message: "Something failed on our side.", requestId: ids.requestId } });
  }
};
}
