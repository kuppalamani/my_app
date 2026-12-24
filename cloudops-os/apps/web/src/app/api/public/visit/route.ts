import { type NextRequest, NextResponse } from "next/server";
import { COUNTED_PAGES, cleanSrc, countVisit } from "@/lib/visits";

export const dynamic = "force-dynamic";

/** Adds one to today's counter. Sets no cookie and keeps nothing about the visitor. */
export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.nextUrl.host) return new NextResponse(null, { status: 204 });
  const body = await req.json().catch(() => ({})) as { page?: string; src?: string };
  if (!COUNTED_PAGES.includes(body.page as never)) return new NextResponse(null, { status: 204 });
  await countVisit(body.page!, cleanSrc(body.src)).catch(() => undefined);
  return new NextResponse(null, { status: 204, headers: { "cache-control": "no-store" } });
}
