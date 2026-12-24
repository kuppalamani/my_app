import { type NextRequest, NextResponse } from "next/server";
import { inProcessApi, SESSION_COOKIE } from "@/lib/auth-config";
import { revalidateTag } from "next/cache";
import { currentSession } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * Backend-for-frontend. The browser calls same-origin /api/v1/*.
 * - Vercel + Neon: the owner API runs right here, after the session is verified again.
 * - AWS: proxied to API Gateway with the ID token from the httpOnly cookie.
 * Tokens are never readable by client-side JavaScript. CSRF: state-changing calls must carry a
 * same-origin Origin header.
 */
async function handle(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  if (req.method !== "GET") {
    const origin = req.headers.get("origin");
    if (!origin || new URL(origin).host !== req.nextUrl.host)
      return NextResponse.json({ error: { code: "csrf", message: "Cross-origin request blocked." } }, { status: 403 });
  }
  const token = req.cookies.get(SESSION_COOKIE)?.value;

  if (inProcessApi()) {
    const session = await currentSession(req.headers);
    if (session?.needsSecondFactor)
      return NextResponse.json({ error: { code: "second_factor_required", message: "Add an authenticator app or a passkey on the account page first." } }, { status: 403 });
    if (!session?.isOwner)
      return NextResponse.json({ error: { code: session ? "forbidden" : "unauthenticated", message: "Sign in as the owner to continue." } }, { status: session ? 403 : 401 });
    const { getBackend } = await import("@/lib/backend");
    const backend = await getBackend();
    const headers: Record<string, string> = {};
    const ifMatch = req.headers.get("if-match");
    if (ifMatch) headers["if-match"] = ifMatch;
    const res = await backend.owner({
      ownerId: session.sub, method: req.method, path: `/v1/${path.join("/")}`,
      query: Object.fromEntries(req.nextUrl.searchParams), headers,
      body: ["GET", "HEAD"].includes(req.method) ? undefined : await req.text(),
    });
    // A change may alter what the public pages show; let them read fresh data.
    if (req.method !== "GET" && (res.statusCode ?? 500) < 300) { revalidateTag("public"); revalidateTag("portfolio"); }
    return new NextResponse(res.body as string, { status: res.statusCode, headers: { ...(res.headers as Record<string, string>), "cache-control": "no-store" } });
  }

  const target = new URL(`${process.env.API_BASE_URL}/v1/${path.map(encodeURIComponent).join("/")}`);
  target.search = req.nextUrl.search;
  const headers: Record<string, string> = { "content-type": "application/json", "x-correlation-id": crypto.randomUUID() };
  if (token) headers.authorization = `Bearer ${token}`;
  const ifMatch = req.headers.get("if-match");
  if (ifMatch) headers["if-match"] = ifMatch;
  const upstream = await fetch(target, {
    method: req.method, headers, cache: "no-store",
    body: ["GET", "HEAD"].includes(req.method) ? undefined : await req.text(),
  });
  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers: { "content-type": upstream.headers.get("content-type") ?? "application/json", "cache-control": "no-store" },
  });
}
export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
