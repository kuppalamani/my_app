import { isoDurationMinutes } from "@cloudops/core";

export interface PlaylistVideo { videoId: string; title: string; minutes: number }
export interface ChannelUploads { channelTitle: string; playlistId: string; videos: PlaylistVideo[] }
export interface YouTubeClient {
  playlistVideos(playlistId: string, max: number): Promise<PlaylistVideo[]>;
  /** channel is "@handle" or "channel/UC…" as parsed from the link. Newest uploads first. */
  channelUploads(channel: string, max: number): Promise<ChannelUploads>;
}

type Fetch = (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

const API = "https://www.googleapis.com/youtube/v3";

/**
 * Reads playlists through the official YouTube Data API v3 (playlistItems + videos), never by
 * scraping. Private and deleted videos are skipped. Costs about 1 quota unit per 50 videos.
 */
export function createYouTubeClient(apiKey: string, fetchImpl: Fetch = fetch as unknown as Fetch): YouTubeClient {
  async function get<T>(path: string, params: Record<string, string>): Promise<T> {
    const qs = new URLSearchParams({ ...params, key: apiKey });
    const res = await fetchImpl(`${API}/${path}?${qs}`);
    if (!res.ok) {
      const err = new Error(`YouTube API ${path} returned ${res.status}`) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }
    return (await res.json()) as T;
  }

  const client: YouTubeClient = {
    async channelUploads(channel, max) {
      const by: Record<string, string> | null = channel.startsWith("@") ? { forHandle: channel } : channel.startsWith("channel/") ? { id: channel.slice(8) } : null;
      if (!by) throw Object.assign(new Error("Unsupported channel link"), { status: 422 });
      const res = await get<{ items?: Array<{ snippet?: { title?: string }; contentDetails?: { relatedPlaylists?: { uploads?: string } } }> }>(
        "channels", { part: "snippet,contentDetails", ...by });
      const ch = res.items?.[0];
      const uploads = ch?.contentDetails?.relatedPlaylists?.uploads;
      if (!uploads) throw Object.assign(new Error("Channel not found"), { status: 404 });
      return { channelTitle: ch?.snippet?.title ?? channel, playlistId: uploads, videos: await client.playlistVideos(uploads, max) };
    },
    async playlistVideos(playlistId, max) {
      const items: Array<{ videoId: string; title: string }> = [];
      let pageToken: string | undefined;
      do {
        const page = await get<{ nextPageToken?: string; items?: Array<{ snippet?: { title?: string }; contentDetails?: { videoId?: string } }> }>(
          "playlistItems", { part: "snippet,contentDetails", maxResults: "50", playlistId, ...(pageToken ? { pageToken } : {}) },
        );
        for (const it of page.items ?? []) {
          const videoId = it.contentDetails?.videoId;
          const title = it.snippet?.title ?? "";
          if (videoId && title !== "Private video" && title !== "Deleted video") items.push({ videoId, title });
        }
        pageToken = page.nextPageToken;
      } while (pageToken && items.length < max);

      const picked = items.slice(0, max);
      const minutes = new Map<string, number>();
      for (let i = 0; i < picked.length; i += 50) {
        const ids = picked.slice(i, i + 50).map((v) => v.videoId).join(",");
        const vids = await get<{ items?: Array<{ id: string; contentDetails?: { duration?: string } }> }>("videos", { part: "contentDetails", id: ids });
        for (const v of vids.items ?? []) minutes.set(v.id, isoDurationMinutes(v.contentDetails?.duration ?? ""));
      }
      return picked.map((v) => ({ ...v, minutes: minutes.get(v.videoId) ?? 0 }));
    },
  };
  return client;
}
