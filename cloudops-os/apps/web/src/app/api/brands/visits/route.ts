import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { currentSession } from "@/lib/session";
import { visitSummary } from "@/lib/visits";

export const dynamic = "force-dynamic";

export async function GET() {
  const s = await currentSession(await headers());
  if (!s?.isOwner || s.needsSecondFactor) return NextResponse.json({ error: { message: "Sign in as the owner." } }, { status: 401 });
  return NextResponse.json({ rows: await visitSummary(30) }, { headers: { "cache-control": "no-store" } });
}
