import "server-only";

/** Calls the owner API in-process for a signed-in owner (server routes only). */
export async function ownerCall<T = any>(ownerId: string, method: string, path: string, body?: unknown, query: Record<string, string> = {}, version?: number): Promise<T> {
  const { getBackend } = await import("./backend");
  const backend = await getBackend();
  const r = await backend.owner({ ownerId, method, path, query, headers: { "content-type": "application/json", ...(version !== undefined ? { "if-match": String(version) } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const parsed = r.body ? JSON.parse(r.body as string) : {};
  if ((r.statusCode ?? 500) >= 300) throw new Error(parsed?.error?.message ?? `Request failed (${r.statusCode})`);
  return parsed as T;
}

export async function ownerListAll<T = any>(ownerId: string, entityPath: string, query: Record<string, string> = {}): Promise<T[]> {
  const out: T[] = [];
  let cursor: string | undefined;
  do {
    const page = await ownerCall<{ items: T[]; nextCursor?: string | null }>(ownerId, "GET", `/v1/${entityPath}`, undefined, { limit: "200", ...query, ...(cursor ? { cursor } : {}) });
    out.push(...page.items); cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return out;
}
