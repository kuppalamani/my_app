import { type NextRequest, NextResponse } from "next/server";
import { currentSession } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * Video titles for pasted YouTube links, from YouTube's public oEmbed endpoint (no key, no
 * scraping). Durations come from the player when the video is first opened.
 */
export async function GET(req: NextRequest) {
  const s = await currentSession(req.headers);
  if (!s?.isOwner || s.needsSecondFactor) return NextResponse.json({ error: { message: "Sign in as the owner." } }, { status: 401 });
  const ids = (req.nextUrl.searchParams.get("ids") ?? "").split(",").filter((x) => /^[A-Za-z0-9_-]{11}$/.test(x)).slice(0, 50);
  const out: Record<string, { title: string; author?: string } | null> = {};
  await Promise.all(ids.map(async (id) => {
    try {
      const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`, { next: { revalidate: 86_400 } });
      if (!r.ok) { out[id] = null; return; }
      const j = (await r.json()) as { title?: string; author_name?: string };
      out[id] = { title: String(j.title ?? "").slice(0, 200), author: j.author_name };
    } catch { out[id] = null; }
  }));
  return NextResponse.json({ videos: out });
}
