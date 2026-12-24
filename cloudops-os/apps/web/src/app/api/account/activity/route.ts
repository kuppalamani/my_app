import { type NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/backend";
import { currentSession } from "@/lib/session";
import { ownerUserId } from "@/lib/auth";
import { emailStatus } from "@/lib/email";

export const dynamic = "force-dynamic";

/** The owner's recent account activity: sign-ins, setup and security changes. */
export async function GET(req: NextRequest) {
  const session = await currentSession(req.headers);
  if (!session?.isOwner) return NextResponse.json({ error: { code: "unauthenticated", message: "Sign in as the owner to continue." } }, { status: 401 });
  const owner = session.dev ? null : await ownerUserId().catch(() => null);
  const db = await getDb();
  const rows = await db.query<{ at: string; action: string; ip: string | null; user_agent: string | null }>(
    "SELECT at, action, ip, user_agent FROM audit_log WHERE user_id = $1 OR user_id IS NULL OR $1 IS NULL ORDER BY at DESC LIMIT 25",
    [owner],
  ).catch(() => ({ rows: [] }));
  return NextResponse.json({
    items: rows.rows,
    ownerConfigured: !!owner,
    via: session.via,
    githubLogin: (process.env.GITHUB_LOGIN ?? "on").toLowerCase() !== "off",
    email: emailStatus(),
  }, { headers: { "cache-control": "no-store" } });
}
