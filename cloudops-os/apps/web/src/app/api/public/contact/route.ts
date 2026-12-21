import { type NextRequest, NextResponse } from "next/server";
import { getBackend } from "@/lib/backend";

export const dynamic = "force-dynamic";

/** Contact form (Vercel deployment). Rate limit, Turnstile check and spam filter run in the public API. */
export async function POST(req: NextRequest) {
  const ip = (req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0] ?? "0.0.0.0").trim();
  const backend = await getBackend();
  const res = await backend.public("POST /public/contact", { body: await req.text(), ip, headers: {} });
  return new NextResponse(res.body as string, { status: res.statusCode, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
