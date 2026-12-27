import { DEFAULT_COMPLETION_THRESHOLD, isWatchedEnough, mergeRanges, uniqueSeconds, type Range } from "@cloudops/core";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  ENTITIES, trackProgress, nextTrackStatus, dayInTz, weekMinutes, learningStreak, activityHeatmap,
  parseLearningUrl, type StoredRecord, type ResourceProgress,
} from "@cloudops/core";
import type { Repo, RepoCtx } from "./repo.js";
import { HttpError } from "./http.js";
import type { YouTubeClient } from "./youtube.js";

const T = ENTITIES.LearningTrack;
const R = ENTITIES.LearningResource;
const A = ENTITIES.LearningActivity;

const asProgress = (r: StoredRecord): ResourceProgress & { id: string } => ({
  id: r.id,
  status: (r.status as ResourceProgress["status"]) ?? "available",
  totalItems: Number(r.totalItems ?? 1),
  completedItems: Number(r.completedItems ?? 0),
  totalMinutes: Number(r.totalMinutes ?? 0),
  watchedMinutes: Number(r.watchedMinutes ?? 0),
  order: Number(r.order ?? 0),
});

export function createLearning(repo: Repo, deps: { youtube?: YouTubeClient; now?: () => Date } = {}) {
  const now = deps.now ?? (() => new Date());

  async function logActivity(ctx: RepoCtx, trackId: string, resourceId: string, minutes: number, items: number) {
    if (minutes <= 0 && items <= 0) return null;
    return repo.create(A, ctx, {
      trackId, resourceId, date: dayInTz(now()), minutes: Math.min(1440, Math.max(1, Math.round(minutes))), itemsCompleted: Math.max(0, items),
    });
  }

  /**
   * Recomputes a track's derived fields from its resources, and with sequencing on unlocks the
   * first unfinished resource. Safe to call any number of times.
   */
  async function recomputeTrack(ctx: RepoCtx, trackId: string) {
    const track = await repo.get(T, ctx.ownerId, trackId);
    let resources = await repo.listAll(R, ctx.ownerId, { parentId: trackId });
    let unlocked: StoredRecord | null = null;

    const sorted = [...resources].sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0));
    const firstOpen = sorted.find((r) => r.status !== "completed");
    if (track.sequenced && firstOpen && firstOpen.status === "locked") {
      unlocked = await repo.saveServerFields(R, { ...ctx, requestId: `${ctx.requestId}-unlock` }, firstOpen, { status: "available" }, "unlock");
      resources = resources.map((r) => (r.id === unlocked!.id ? unlocked! : r));
    }

    const p = trackProgress(resources.map(asProgress));
    const status = nextTrackStatus(String(track.status ?? "planned"), p);
    const lastActivityAt = resources.map((r) => String(r.completedAt ?? "")).sort().at(-1) || track.lastActivityAt || null;
    const unchanged =
      track.totalResources === p.totalResources && track.completedResources === p.completedResources &&
      track.progressPct === p.progressPct && track.completedHours === p.completedHours && track.status === status;
    const saved = unchanged
      ? track
      : await repo.saveServerFields(T, { ...ctx, requestId: `${ctx.requestId}-track` }, track, { ...p, status, lastActivityAt }, "recompute");
    return { track: saved, unlocked };
  }

  async function completeResource(ctx: RepoCtx, id: string) {
    const r = await repo.get(R, ctx.ownerId, id);
    if (r.status === "locked") throw new HttpError(409, "locked", "Finish the earlier items in this track first.");
    if (r.status === "completed") {
      // Idempotent: a double tap or a retried request never logs the time twice.
      const { track } = await recomputeTrack(ctx, String(r.trackId));
      return { resource: r, track, unlocked: null, alreadyCompleted: true };
    }
    const total = Number(r.totalItems ?? 1);
    const minutesLeft = Math.max(0, Number(r.totalMinutes ?? 0) - Number(r.watchedMinutes ?? 0));
    const itemsLeft = Math.max(0, total - Number(r.completedItems ?? 0));
    const resource = await repo.saveServerFields(R, ctx, r, {
      status: "completed", completedItems: total, watchedMinutes: Number(r.totalMinutes ?? 0), completedAt: now().toISOString(), completedManually: true,
    }, "complete");
    // Ticked as watched elsewhere: the owner's own word, so the video's remaining length counts as study time.
    await logActivity(ctx, String(r.trackId), r.id, minutesLeft || 1, itemsLeft || 1);
    const { track, unlocked } = await recomputeTrack(ctx, String(r.trackId));
    return { resource, track, unlocked, alreadyCompleted: false };
  }

  const ProgressBody = z.object({
    completedItems: z.number().int().min(0).optional(),
    watchedMinutes: z.number().min(0).optional(),
    /** Minutes spent in this session, when the owner logs time without exact watch position. */
    minutes: z.number().int().min(1).max(1440).optional(),
    currentItem: z.string().max(200).optional(),
  }).strict();

  async function logProgress(ctx: RepoCtx, id: string, body: unknown) {
    const parsed = ProgressBody.safeParse(body);
    if (!parsed.success)
      throw new HttpError(422, "validation_failed", "Some fields need attention.", parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })));
    const b = parsed.data;
    const r = await repo.get(R, ctx.ownerId, id);
    if (r.status === "locked") throw new HttpError(409, "locked", "Finish the earlier items in this track first.");
    const total = Number(r.totalItems ?? 1);
    const prevItems = Number(r.completedItems ?? 0);
    const prevMin = Number(r.watchedMinutes ?? 0);
    const items = Math.min(total, b.completedItems ?? prevItems);
    const watched = b.watchedMinutes ?? (b.minutes ? Math.min(Number(r.totalMinutes ?? 0) || Infinity, prevMin + b.minutes) : prevMin);
    const done = items >= total;
    const resource = await repo.saveServerFields(R, ctx, r, {
      completedItems: items, watchedMinutes: watched, ...(b.currentItem !== undefined ? { currentItem: b.currentItem } : {}),
      status: done ? "completed" : "in_progress", ...(done && !r.completedAt ? { completedAt: now().toISOString() } : {}),
    }, "progress");
    await logActivity(ctx, String(r.trackId), r.id, b.minutes ?? Math.max(0, watched - prevMin), Math.max(0, items - prevItems));
    const { track, unlocked } = await recomputeTrack(ctx, String(r.trackId));
    return { resource, track, unlocked };
  }

  const PlaybackBody = z.object({
    /** Segments played since the last report, in seconds of video time. */
    ranges: z.array(z.tuple([z.number().min(0), z.number().min(0)])).max(200).default([]),
    position: z.number().min(0).max(86_400).optional(),
    duration: z.number().positive().max(86_400).optional(),
    /** Real seconds spent watching since the last report (counts towards learning time). */
    seconds: z.number().min(0).max(3600).default(0),
    threshold: z.number().min(0.5).max(1).optional(),
  }).strict();

  /**
   * Records what was actually played in the embedded player. Completion needs the unique watched
   * share to reach the threshold, so opening a video or jumping to the end never completes it.
   */
  async function playback(ctx: RepoCtx, id: string, body: unknown) {
    const parsed = PlaybackBody.safeParse(body);
    if (!parsed.success)
      throw new HttpError(422, "validation_failed", "Playback report was not understood.", parsed.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })));
    const b = parsed.data;
    const r = await repo.get(R, ctx.ownerId, id);
    const duration = b.duration ?? (Number(r.durationSec ?? 0) || undefined);
    const ranges = mergeRanges([...((r.watchedRanges as Range[] | undefined) ?? []), ...(b.ranges as Range[])]).slice(-500);
    const unique = uniqueSeconds(ranges, duration);
    const done = r.status === "completed" || (duration ? isWatchedEnough(ranges, duration, b.threshold ?? DEFAULT_COMPLETION_THRESHOLD) : false);
    const resource = await repo.saveServerFields(R, ctx, r, {
      watchedRanges: ranges,
      ...(b.position !== undefined ? { lastPosition: b.position } : {}),
      ...(duration ? { durationSec: duration, totalMinutes: Math.round((duration / 60) * 10) / 10 } : {}),
      watchedMinutes: Math.round((unique / 60) * 10) / 10,
      status: done ? "completed" : r.status === "locked" ? "locked" : unique > 0 ? "in_progress" : r.status,
      ...(done ? { completedItems: Number(r.totalItems ?? 1) } : {}),
      ...(done && !r.completedAt ? { completedAt: now().toISOString() } : {}),
    }, "playback");
    const minutes = Math.floor(b.seconds / 60);
    if (minutes > 0) await logActivity(ctx, String(r.trackId), r.id, minutes, done && r.status !== "completed" ? 1 : 0);
    const changed = done !== (r.status === "completed") || r.status !== resource.status;
    const track = changed ? (await recomputeTrack(ctx, String(r.trackId))).track : null;
    return { resource, track, completedNow: done && r.status !== "completed" };
  }

  /** Undo a completion (for example ticked by mistake); keeps the watched history. */
  async function reopenResource(ctx: RepoCtx, id: string) {
    const r = await repo.get(R, ctx.ownerId, id);
    const watched = Number(r.watchedMinutes ?? 0);
    const resource = await repo.saveServerFields(R, ctx, r, { status: watched > 0 ? "in_progress" : "available", completedAt: null, completedItems: 0, completedManually: false }, "reopen");
    const { track } = await recomputeTrack(ctx, String(r.trackId));
    return { resource, track };
  }

  async function stats(ownerId: string, trackId?: string) {
    const today = dayInTz(now());
    const acts = (await repo.listAll(A, ownerId, trackId ? { parentId: trackId } : {})).map((a) => ({
      date: String(a.date), minutes: Number(a.minutes ?? 0), itemsCompleted: Number(a.itemsCompleted ?? 0),
    }));
    const week = weekMinutes(acts, today);
    return { today, week: week.days, weekMinutes: week.totalMinutes, streak: learningStreak(acts, today), heatmap: activityHeatmap(acts, today, 10) };
  }

  /** Imports a YouTube playlist, or a channel's latest uploads (oldest first), as videos on the track. */
  async function importPlaylist(ctx: RepoCtx, trackId: string, body: unknown) {
    const b = (body ?? {}) as { url?: unknown; max?: unknown };
    const parsed = parseLearningUrl(String(b.url ?? ""));
    if (!parsed || (parsed.kind !== "youtube_playlist" && parsed.kind !== "youtube_channel"))
      throw new HttpError(422, "validation_failed", "Paste a YouTube playlist link (with list=…) or a channel link (youtube.com/@name).");
    if (parsed.kind === "youtube_channel" && parsed.handle.startsWith("c/"))
      throw new HttpError(422, "validation_failed", "Open the channel and copy its @handle link, like youtube.com/@name. Old /c/ links can't be looked up.");
    if (!deps.youtube)
      throw new HttpError(501, "youtube_not_configured", "YouTube sync isn't set up yet. Add the videos by hand for now, or add a YouTube Data API key to turn on import.");
    const max = Math.min(200, Math.max(1, Math.round(Number(b.max ?? (parsed.kind === "youtube_channel" ? 50 : 200))) || 50));
    const track = await repo.get(T, ctx.ownerId, trackId);
    const existing = await repo.listAll(R, ctx.ownerId, { parentId: trackId });
    const known = new Set(existing.map((r) => String(r.url)));
    let videos: Array<{ videoId: string; title: string; minutes: number }>;
    let listId: string | null = null;
    let source: string | null = null;
    if (parsed.kind === "youtube_playlist") {
      listId = parsed.playlistId;
      videos = await deps.youtube.playlistVideos(parsed.playlistId, max);
    } else {
      const ch = await deps.youtube.channelUploads(parsed.handle, max);
      videos = [...ch.videos].reverse(); // learn in the order they were published
      source = ch.channelTitle;
    }
    let order = existing.reduce((m, r) => Math.max(m, Number(r.order ?? 0)), -1) + 1;
    const blocked = Boolean(track.sequenced) && existing.some((r) => r.status !== "completed");
    let created = 0;
    for (const [i, v] of videos.entries()) {
      const vurl = listId ? `https://www.youtube.com/watch?v=${v.videoId}&list=${listId}` : `https://www.youtube.com/watch?v=${v.videoId}`;
      if (known.has(vurl)) continue;
      const status = track.sequenced ? (blocked || i > 0 ? "locked" : "available") : "available";
      await repo.create(R, { ...ctx, requestId: `${ctx.requestId}-${randomUUID().slice(0, 8)}` }, {
        trackId, kind: "youtube_video", title: v.title.slice(0, 200) || `Video ${i + 1}`, url: vurl,
        order: order++, totalItems: 1, totalMinutes: v.minutes, syncMode: "youtube_api", status,
      });
      created++;
    }
    const { track: saved } = await recomputeTrack(ctx, trackId);
    return { imported: created, skipped: videos.length - created, source, track: saved };
  }

  return { recomputeTrack, completeResource, logProgress, stats, importPlaylist, playback, reopenResource };
}
export type Learning = ReturnType<typeof createLearning>;
