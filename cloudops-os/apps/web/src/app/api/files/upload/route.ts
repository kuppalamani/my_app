import { type NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth-config";
import { verifySession } from "@/lib/session";
import { getBackend } from "@/lib/backend";
import { appOrigin } from "@/lib/auth-config";
import { deleteFile, extOf, MAX_BYTES, newPath, putFile, TYPES } from "@/lib/files";

export const dynamic = "force-dynamic";

const fail = (status: number, code: string, message: string) => NextResponse.json({ error: { code, message } }, { status });

/** Uploads one learning file to private storage and adds it to the track as a resource. */
export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (!origin || new URL(origin).host !== req.nextUrl.host) return fail(403, "csrf", "Cross-origin request blocked.");
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!session?.isOwner) return fail(401, "unauthenticated", "Sign in as the owner to continue.");

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const trackId = String(form?.get("trackId") ?? "");
  if (!(file instanceof File) || !trackId) return fail(422, "validation_failed", "Choose a file and a track.");
  if (file.size === 0) return fail(422, "validation_failed", "That file is empty.");
  if (file.size > MAX_BYTES) return fail(413, "too_large", "That file is over 4 MB. For videos, upload to YouTube (unlisted works) and paste the link.");
  const ext = extOf(file.name);
  const contentType = TYPES[ext];
  if (!contentType) return fail(415, "unsupported_type", "Upload a PDF, image, text, Markdown, CSV, JSON, Word, PowerPoint, Excel or ZIP file.");

  const backend = await getBackend();
  // The track must exist and belong to the owner before anything is stored.
  const track = await backend.owner({ ownerId: session.sub, method: "GET", path: `/v1/learning-tracks/${encodeURIComponent(trackId)}`, query: {}, headers: {} });
  if (track.statusCode !== 200) return fail(404, "not_found", "That track wasn't found.");

  const path = newPath(`learning/${trackId}`, file.name);
  try {
    await putFile(path, Buffer.from(await file.arrayBuffer()), contentType);
  } catch (e) {
    const status = (e as { status?: number }).status ?? 502;
    return fail(status, "storage_failed", status === 501 ? (e as Error).message : "The file couldn't be stored. Try again.");
  }
  const title = String(form?.get("title") ?? "").trim().slice(0, 200) || file.name;
  const created = await backend.owner({
    ownerId: session.sub, method: "POST", path: "/v1/learning-resources", query: {}, headers: {},
    body: JSON.stringify({
      trackId, kind: "file", title, url: `${appOrigin()}/api/files/${path.split("/").map(encodeURIComponent).join("/")}`,
      order: Math.max(0, Number(form?.get("order") ?? 0) || 0), totalItems: 1, totalMinutes: 0,
      status: form?.get("locked") === "1" ? "locked" : "available",
    }),
  });
  if (created.statusCode !== 201) {
    await deleteFile(path);
    return new NextResponse(created.body as string, { status: created.statusCode, headers: { "content-type": "application/json" } });
  }
  return NextResponse.json({ resource: JSON.parse(created.body as string) }, { status: 201 });
}
