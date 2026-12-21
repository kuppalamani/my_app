import { type NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth-config";
import { verifySession } from "@/lib/session";
import { getFile } from "@/lib/files";

export const dynamic = "force-dynamic";

/** Serves a private upload to the signed-in owner only. Sandboxed so a file can never run script. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!session?.isOwner) return NextResponse.json({ error: { code: "unauthenticated", message: "Sign in as the owner to continue." } }, { status: 401 });
  const { path } = await params;
  if (path.some((p) => p === ".." || p.includes("\\"))) return new NextResponse(null, { status: 400 });
  const joined = path.join("/");
  if (!joined.startsWith("learning/")) return new NextResponse(null, { status: 404 });
  const file = await getFile(joined).catch(() => null);
  if (!file) return NextResponse.json({ error: { code: "not_found", message: "That file wasn't found." } }, { status: 404 });
  const name = path.at(-1) ?? "file";
  return new NextResponse(file.body as BodyInit, {
    headers: {
      "content-type": file.contentType,
      "content-disposition": `inline; filename="${name.replace(/"/g, "")}"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      "content-security-policy": "sandbox; default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
    },
  });
}
