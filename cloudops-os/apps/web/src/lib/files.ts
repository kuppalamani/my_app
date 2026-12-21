import "server-only";
import { randomUUID } from "node:crypto";

/**
 * Private file storage for learning uploads. Vercel Blob (private access) when
 * BLOB_READ_WRITE_TOKEN is set; a local folder (.data/uploads) in development only.
 * Files are never public: they're served through /api/files, which checks the owner session.
 */
export const MAX_BYTES = 4 * 1024 * 1024; // Vercel functions accept request bodies up to 4.5 MB

/** Allowed types, mapped from extension. HTML and SVG are refused so a file can't run script. */
export const TYPES: Record<string, string> = {
  pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif",
  txt: "text/plain; charset=utf-8", md: "text/markdown; charset=utf-8", csv: "text/csv; charset=utf-8", json: "application/json",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  zip: "application/zip",
};
export const extOf = (name: string) => (name.toLowerCase().match(/\.([a-z0-9]{1,5})$/)?.[1] ?? "");
const safeName = (name: string) => name.normalize("NFKD").replace(/[^\w.\- ]+/g, "").replace(/\s+/g, "-").slice(-80) || "file";

export function newPath(folder: string, name: string) {
  return `${folder.replace(/[^\w/-]/g, "")}/${randomUUID()}/${safeName(name)}`;
}

const blobEnabled = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);
const localRoot = async () => (await import("node:path")).resolve(process.cwd(), ".data/uploads");

function assertConfigured() {
  if (!blobEnabled() && process.env.NODE_ENV === "production")
    throw Object.assign(new Error("File storage isn't set up. Create a Blob store in Vercel (Storage → Blob) and connect it to this project."), { status: 501 });
}

export async function putFile(path: string, data: Buffer, contentType: string) {
  assertConfigured();
  if (blobEnabled()) {
    const { put } = await import("@vercel/blob");
    await put(path, data, { access: "private", contentType, addRandomSuffix: false });
    return;
  }
  const { mkdir, writeFile } = await import("node:fs/promises");
  const { dirname, join } = await import("node:path");
  const full = join(await localRoot(), path);
  await mkdir(dirname(full), { recursive: true });
  await writeFile(full, data);
}

export async function getFile(path: string): Promise<{ body: ReadableStream | Buffer; contentType: string } | null> {
  assertConfigured();
  const contentType = TYPES[extOf(path)] ?? "application/octet-stream";
  if (blobEnabled()) {
    const { get } = await import("@vercel/blob");
    const r = await get(path, { access: "private" }).catch(() => null);
    if (!r || r.statusCode !== 200) return null;
    return { body: r.stream, contentType };
  }
  const { readFile } = await import("node:fs/promises");
  const { join, normalize } = await import("node:path");
  const root = await localRoot();
  const full = normalize(join(root, path));
  if (!full.startsWith(root)) return null;
  const buf = await readFile(full).catch(() => null);
  return buf ? { body: buf, contentType } : null;
}

export async function deleteFile(path: string) {
  if (blobEnabled()) { const { del } = await import("@vercel/blob"); await del(path).catch(() => undefined); return; }
  const { rm } = await import("node:fs/promises");
  const { join } = await import("node:path");
  await rm(join(await localRoot(), path), { force: true }).catch(() => undefined);
}
