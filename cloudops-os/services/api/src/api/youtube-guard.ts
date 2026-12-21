import { HttpError } from "../lib/http.js";
import { createYouTubeClient, type YouTubeClient } from "../lib/youtube.js";

/**
 * YouTube client that resolves its API key lazily and turns API failures into clear messages.
 * An empty key means import is turned off and the screen offers adding videos by hand.
 */
export function youtubeFromKey(getKey: () => Promise<string>): YouTubeClient {
  const guard = async <T>(fn: (c: YouTubeClient) => Promise<T>): Promise<T> => {
    const key = await getKey();
    if (!key) throw new HttpError(501, "youtube_not_configured", "YouTube sync isn't set up yet. Add the videos by hand for now, or add a YouTube Data API key to turn on import.");
    try {
      return await fn(createYouTubeClient(key));
    } catch (e) {
      const status = (e as { status?: number }).status;
      if (status === 404) throw new HttpError(404, "playlist_not_found", "That playlist or channel wasn't found. Check it's public or unlisted, not private.");
      if (status === 403) throw new HttpError(502, "youtube_quota", "YouTube refused the request (quota or key). Try again later or add videos by hand.");
      throw e;
    }
  };
  return {
    playlistVideos: (playlistId, max) => guard((c) => c.playlistVideos(playlistId, max)),
    channelUploads: (channel, max) => guard((c) => c.channelUploads(channel, max)),
  };
}
