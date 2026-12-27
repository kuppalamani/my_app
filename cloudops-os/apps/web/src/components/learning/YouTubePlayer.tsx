"use client";

import { useEffect, useRef } from "react";

/* Minimal typings for the YouTube IFrame Player API. */
interface YTPlayer {
  getCurrentTime(): number; getDuration(): number; getPlayerState(): number; getPlaybackRate(): number;
  getPlaylist(): string[] | null; destroy(): void; seekTo(s: number, allow: boolean): void;
}
declare global {
  interface Window { YT?: { Player: new (el: HTMLElement, opts: Record<string, unknown>) => YTPlayer; PlayerState: Record<string, number> }; onYouTubeIframeAPIReady?: () => void }
}

let apiPromise: Promise<void> | null = null;
/** Loads the official IFrame API once. */
export function loadYouTubeApi(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.YT?.Player) return Promise.resolve();
  apiPromise ??= new Promise<void>((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(); };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api"; s.async = true;
    s.onerror = () => { apiPromise = null; reject(new Error("The YouTube player could not load. Check your connection.")); };
    document.head.appendChild(s);
  });
  return apiPromise;
}

/** Reads a public playlist's video IDs through a hidden player (no API key needed). */
export async function playlistIds(listId: string): Promise<string[]> {
  await loadYouTubeApi();
  return new Promise((resolve, reject) => {
    const host = document.createElement("div");
    host.style.cssText = "position:absolute;width:1px;height:1px;left:-9999px;top:0;";
    const inner = document.createElement("div"); host.appendChild(inner); document.body.appendChild(host);
    let done = false;
    const finish = (fn: () => void) => { if (done) return; done = true; fn(); setTimeout(() => { try { p.destroy(); } catch { /* ignore */ } host.remove(); }, 0); };
    const timer = setTimeout(() => finish(() => reject(new Error("The playlist didn't load. Check it is public or unlisted."))), 20000);
    const p = new window.YT!.Player(inner, {
      host: "https://www.youtube-nocookie.com",
      playerVars: { listType: "playlist", list: listId, autoplay: 0, mute: 1 },
      events: {
        onReady: () => {
          // The list fills in shortly after ready; poll briefly.
          let tries = 0;
          const poll = () => {
            const ids = p.getPlaylist();
            if (ids?.length) { clearTimeout(timer); finish(() => resolve(ids.slice(0, 200))); }
            else if (++tries < 30) setTimeout(poll, 300);
            else { clearTimeout(timer); finish(() => reject(new Error("That playlist is empty or private."))); }
          };
          poll();
        },
        onError: () => { clearTimeout(timer); finish(() => reject(new Error("YouTube refused that playlist. Check the link."))); },
      },
    });
  });
}

export interface PlaybackReport { ranges: Array<[number, number]>; position: number; duration: number; seconds: number }

/**
 * Embedded player that records only what is really played: each second of video time that
 * plays normally extends the current segment; a seek starts a new one, so skipping ahead never
 * counts as watched. Reports every 30 seconds, on pause, on end and when closed.
 */
export function YouTubePlayer({ videoId, start = 0, onReport, title }: { videoId: string; start?: number; title: string; onReport: (r: PlaybackReport) => Promise<void> | void }) {
  const box = useRef<HTMLDivElement>(null);
  const report = useRef(onReport); report.current = onReport;
  // The start position is read once per video, so progress updates never reload the player.
  const startAt = useRef(start); startAt.current = start;

  useEffect(() => {
    let player: YTPlayer | null = null;
    let tick: ReturnType<typeof setInterval> | null = null;
    let segments: Array<[number, number]> = [];
    let seg: [number, number] | null = null;
    let last: number | null = null;
    let secs = 0; // real seconds spent playing since the last report
    let carry = 0; // seconds under a whole minute, kept for the next report
    let sinceFlush = 0;
    let cancelled = false;

    const flush = () => {
      if (!player) return;
      if (seg && seg[1] > seg[0]) segments.push([seg[0], seg[1]]);
      seg = seg ? [seg[1], seg[1]] : null;
      const total = secs + carry;
      const whole = Math.floor(total / 60) * 60;
      carry = total - whole; secs = 0; sinceFlush = 0;
      const ranges = segments.filter(([a, b]) => b - a >= 1); segments = [];
      let position = 0, duration = 0;
      try { position = player.getCurrentTime(); duration = player.getDuration(); } catch { /* player gone */ }
      if (!ranges.length && !whole) return;
      void report.current({ ranges, position, duration, seconds: whole });
    };

    loadYouTubeApi().then(() => {
      if (cancelled || !box.current) return;
      const el = document.createElement("div"); box.current.innerHTML = ""; box.current.appendChild(el);
      player = new window.YT!.Player(el, {
        host: "https://www.youtube-nocookie.com", videoId, width: "100%", height: "100%",
        playerVars: { start: Math.floor(startAt.current), rel: 0, modestbranding: 1, playsinline: 1 },
        events: {
          onStateChange: (e: { data: number }) => {
            const S = window.YT!.PlayerState;
            if (e.data === S.PAUSED || e.data === S.ENDED) flush();
          },
        },
      });
      tick = setInterval(() => {
        if (!player) return;
        let state = -1, t = 0;
        try { state = player.getPlayerState(); t = player.getCurrentTime(); } catch { return; }
        if (state !== window.YT!.PlayerState.PLAYING) { last = null; if (seg && seg[1] > seg[0]) { segments.push([seg[0], seg[1]]); } seg = null; return; }
        const rate = (() => { try { return player.getPlaybackRate() || 1; } catch { return 1; } })();
        if (last !== null && t - last >= 0 && t - last <= 2.5 * rate) { seg = seg ? [seg[0], t] : [last, t]; }
        else { if (seg && seg[1] > seg[0]) segments.push([seg[0], seg[1]]); seg = [t, t]; }
        last = t; secs += 1; sinceFlush += 1;
        if (sinceFlush >= 30) flush();
      }, 1000);
    }).catch(() => { if (box.current) box.current.innerHTML = '<p style="padding:16px">The YouTube player could not load. Check your connection, or open the video on YouTube.</p>'; });

    const onHide = () => { if (document.visibilityState === "hidden") flush(); };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onHide);
      if (tick) clearInterval(tick);
      flush();
      try { player?.destroy(); } catch { /* ignore */ }
    };
  }, [videoId]);

  return <div ref={box} className="aspect-video w-full overflow-hidden rounded-[12px] bg-black" role="region" aria-label={`Video player: ${title}`} />;
}
