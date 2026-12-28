import { type NextRequest } from "next/server";
import { currentSession } from "@/lib/session";
import { learnOrigin } from "@/lib/learn-origin";
import { storeSettings } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Owner only: which store settings are present. Says yes or no, never the values. */
export async function GET(req: NextRequest) {
  const session = await currentSession(req.headers);
  if (!session?.isOwner || session.needsSecondFactor) return Response.json({ error: { message: "Sign in as the owner." } }, { status: 401 });
  return Response.json({ settings: storeSettings(), webhookUrl: `${learnOrigin()}/api/store/webhook` }, { headers: { "cache-control": "no-store" } });
}
