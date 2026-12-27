import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import { entityByPath, ENTITIES, GRADES, scheduleReview, dayInTz, type Grade, type ReviewState } from "@cloudops/core";
import type { Repo } from "../lib/repo.js";
import { HttpError, json, parseBody, requestIds } from "../lib/http.js";
import { requireOwner } from "../lib/auth.js";
import { logger } from "../lib/log.js";
import { createLearning, type Learning } from "../lib/learning.js";
import { createRoster } from "../lib/roster.js";
import { createCreator } from "../lib/creator.js";
import { createNotifier, type Notifier } from "../lib/notifier.js";
import { createFinOps, type FinOps } from "../lib/finops.js";

type Event = Pick<APIGatewayProxyEventV2WithJWTAuthorizer, "requestContext" | "headers" | "rawPath" | "queryStringParameters" | "body" | "isBase64Encoded">;

/**
 * Owner API. Mounted at ANY /v1/{proxy+} behind the Cognito JWT authorizer.
 *
 *   GET    /v1/me
 *   GET    /v1/entities                     → entity catalogue for the UI
 *   GET    /v1/preview/portfolio            → exactly what the public API returns
 *   GET    /v1/:entity?cursor&limit&parentId&includeArchived
 *   POST   /v1/:entity
 *   GET    /v1/:entity/:id
 *   PATCH  /v1/:entity/:id                  (If-Match: <version>)
 *   DELETE /v1/:entity/:id                  soft delete
 *   POST   /v1/:entity/:id/archive|unarchive
 *   POST   /v1/:entity/:id/visibility       { visibility, confirm }
 *
 * Learning (server-owned progress; the client never writes derived fields):
 *   GET    /v1/learning/stats?trackId       week minutes, streak, 10-week heatmap
 *   POST   /v1/learning-resources/:id/complete
 *   POST   /v1/learning-resources/:id/progress   { completedItems?, watchedMinutes?, minutes?, currentItem? }
 *   POST   /v1/learning-tracks/:id/import-playlist { url }
 *   POST   /v1/learning-tracks/:id/recompute
 *   GET    /v1/notifications/status | upcoming   POST /v1/notifications/test
 *   POST   /v1/interview-questions/:id/review  { grade: again|hard|good|easy } schedules the next review
 *   GET    /v1/finops/summary   POST /v1/finops/refresh   (AWS Cost Explorer, at most every 6 hours)
 *   POST   /v1/roster/import                  { csv, apply } preview (apply=false) or write the roster
 */
export function makeOwnerHandler(repo: Repo, learning: Learning = createLearning(repo), notifier: Notifier = createNotifier(repo, { sender: async () => null }), finops: FinOps = createFinOps(repo)) {
  const roster = createRoster(repo);
  const creator = createCreator(repo);
  return async (event: Event): Promise<APIGatewayProxyStructuredResultV2> => {
    const ids = requestIds(event);
    const method = event.requestContext.http.method;
    const log = logger({ ...ids, route: `${method} ${event.rawPath}` });
    const started = Date.now();
    try {
      const { ownerId } = requireOwner(event);
      const ctx = { ownerId, actor: ownerId, requestId: ids.requestId };
      const parts = event.rawPath.replace(/^\/v1\/?/, "").split("/").filter(Boolean);
      const q = event.queryStringParameters ?? {};

      if (parts[0] === "me" && method === "GET") return json(200, { ownerId });
      if (parts[0] === "entities" && method === "GET")
        return json(200, Object.values(ENTITIES).map((e) => ({ name: e.name, path: e.path, publishable: e.publicFields.length > 0 })));
      if (parts[0] === "preview" && parts[1] === "portfolio" && method === "GET")
        return json(200, { items: await repo.listPublic() });

      if (parts[0] === "learning" && parts[1] === "stats" && method === "GET")
        return json(200, await learning.stats(ownerId, q.trackId || undefined));
      if (parts[0] === "learning-resources" && parts[1] && method === "POST") {
        if (parts[2] === "complete") return json(200, await learning.completeResource(ctx, parts[1]));
        if (parts[2] === "progress") return json(200, await learning.logProgress(ctx, parts[1], parseBody(event)));
        if (parts[2] === "playback") return json(200, await learning.playback(ctx, parts[1], parseBody(event)));
        if (parts[2] === "reopen") return json(200, await learning.reopenResource(ctx, parts[1]));
      }
      if (parts[0] === "learning-tracks" && parts[1] && method === "POST") {
        if (parts[2] === "import-playlist") return json(200, await learning.importPlaylist(ctx, parts[1], parseBody(event)));
        if (parts[2] === "recompute") return json(200, await learning.recomputeTrack(ctx, parts[1]));
      }

      if (parts[0] === "finops" && !parts[2]) {
        if (parts[1] === "summary" && method === "GET") return json(200, await finops.summary(ownerId));
        if (parts[1] === "refresh" && method === "POST") return json(200, await finops.refresh(ctx));
      }
      if (parts[0] === "notifications" && !parts[2]) {
        if (parts[1] === "status" && method === "GET") return json(200, await notifier.status(ownerId));
        if (parts[1] === "upcoming" && method === "GET") return json(200, await notifier.upcoming(ownerId, Math.min(168, Math.max(1, Number(q.hours ?? 48) || 48))));
        if (parts[1] === "test" && method === "POST") return json(200, await notifier.test(ownerId, ids.requestId));
      }
      if (parts[0] === "interview-questions" && parts[1] && parts[2] === "review" && !parts[3] && method === "POST") {
        const body = parseBody(event) as { grade?: unknown } | null;
        const grade = body?.grade;
        if (!body || Object.keys(body).some((k) => k !== "grade") || !GRADES.includes(grade as Grade))
          throw new HttpError(422, "validation_failed", "grade must be one of again, hard, good or easy.");
        const q = await repo.get(ENTITIES.InterviewQuestion, ownerId, parts[1]);
        const next = scheduleReview(q as ReviewState, grade as Grade, dayInTz(new Date()));
        return json(200, await repo.saveServerFields(ENTITIES.InterviewQuestion, ctx, q, next as unknown as Record<string, unknown>, "review"));
      }
      if (parts[0] === "roster" && parts[1] === "import" && !parts[2] && method === "POST")
        return json(200, await roster.importCsv(ctx, parseBody(event)));

      const def = parts[0] ? entityByPath(parts[0]) : undefined;
      if (!def) throw new HttpError(404, "unknown_entity", `No module is mounted at /v1/${parts[0] ?? ""}.`);
      const [, id, action] = parts;
      if ((def as { serverOnly?: boolean }).serverOnly && method !== "GET")
        throw new HttpError(405, "read_only", `${def.name} records are written by the server only.`);

      // A resource change of any kind re-derives its track (progress, unlocks, status).
      const afterResource = async (rec: Record<string, unknown> | undefined) => {
        if (def.name === "LearningResource" && rec && typeof rec.trackId === "string") await learning.recomputeTrack(ctx, rec.trackId);
      };

      // Each project needs its own web address (/projects/<slug>).
      const checkSlug = async (body: unknown, selfId?: string) => {
        if (def.name !== "Project") return;
        const slug = (body as { slug?: unknown } | null)?.slug;
        if (typeof slug !== "string") return;
        const clash = (await repo.listAll(def, ownerId, { includeArchived: true })).find((p) => p.slug === slug && p.id !== selfId);
        if (clash) throw new HttpError(409, "slug_taken", `The address /projects/${slug} is already used by “${String(clash.title)}”. Pick another.`);
      };

      if (!id && method === "GET")
        return json(200, await repo.list(def, ownerId, {
          cursor: q.cursor, limit: q.limit ? Number(q.limit) : undefined, parentId: q.parentId, includeArchived: q.includeArchived === "true",
        }));
      if (!id && method === "POST") {
        const body = parseBody(event);
        await checkSlug(body);
        if (def.name === "ContentProject") await creator.assertStage(ownerId, (body as { stage?: unknown })?.stage, body as never);
        const created = await repo.create(def, ctx, body);
        if (def.name === "ContentProject") await creator.addSteps(ctx, created);
        await afterResource(created);
        return json(201, created);
      }
      if (id && !action && method === "GET") return json(200, await repo.get(def, ownerId, id));
      if (id && !action && method === "PATCH") {
        const ifMatch = Number(event.headers?.["if-match"]);
        if (!Number.isInteger(ifMatch)) throw new HttpError(428, "precondition_required", "Send the record version in the If-Match header.");
        const body = parseBody(event);
        await checkSlug(body, id);
        if (def.name === "ContentProject") {
          const cur = await repo.get(def, ownerId, id);
          await creator.assertStage(ownerId, (body as { stage?: unknown })?.stage, { ...cur, ...(body as object) });
        }
        const updated = await repo.update(def, ctx, id, body, ifMatch);
        await afterResource(updated);
        return json(200, updated);
      }
      if (id && !action && method === "DELETE") {
        const before = def.name === "LearningResource" ? await repo.get(def, ownerId, id) : undefined;
        await repo.softDelete(def, ctx, id);
        await afterResource(before);
        if (def.name === "ContentProject") await creator.removeSteps(ctx, id);
        // A deleted project takes its milestones with it.
        if (def.name === "Project") for (const m of await repo.listAll(ENTITIES.ProjectMilestone, ownerId, { parentId: id, includeArchived: true })) await repo.softDelete(ENTITIES.ProjectMilestone, ctx, m.id);
        // A deleted book takes its chapters (and their public samples) and release history with it.
        // A deleted learning topic takes its lessons; learning time history is kept.
        if (def.name === "LearningTrack") for (const c of await repo.listAll(ENTITIES.LearningResource, ownerId, { parentId: id, includeArchived: true })) await repo.softDelete(ENTITIES.LearningResource, ctx, c.id);
        if (def.name === "Ebook") for (const child of [ENTITIES.EbookChapter, ENTITIES.EbookRelease])
          for (const c of await repo.listAll(child, ownerId, { parentId: id, includeArchived: true })) await repo.softDelete(child, ctx, c.id);
        return json(200, { deleted: true, id });
      }
      if (id && (action === "archive" || action === "unarchive") && method === "POST") {
        const rec = await repo.setArchived(def, ctx, id, action === "archive");
        await afterResource(rec);
        return json(200, rec);
      }
      if (id && action === "visibility" && method === "POST")
        return json(200, await repo.setVisibility(def, ctx, id, parseBody(event)));

      throw new HttpError(405, "method_not_allowed", `${method} is not supported on this path.`);
    } catch (e) {
      if (e instanceof HttpError) {
        log.warn("request_rejected", { status: e.status, code: e.code });
        return json(e.status, { error: { code: e.code, message: e.message, details: e.details, requestId: ids.requestId } });
      }
      log.error("unhandled_error", { err: (e as Error).message, stack: (e as Error).stack });
      return json(500, { error: { code: "internal", message: "Something failed on our side. Retry, or quote this request id.", requestId: ids.requestId } });
    } finally {
      log.info("request_complete", { durationMs: Date.now() - started });
    }
  };
}

