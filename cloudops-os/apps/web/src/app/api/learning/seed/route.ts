import { type NextRequest, NextResponse } from "next/server";
import { LEARNING_CATALOG } from "@cloudops/core";
import { currentSession } from "@/lib/session";
import { ownerCall, ownerListAll } from "@/lib/owner-call";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Builds the learning sidebar: creates the standard categories and topics that are missing,
 * and files existing topics under the category with the same name. Never deletes or renames.
 */
export async function POST(req: NextRequest) {
  const s = await currentSession(req.headers);
  if (!s?.isOwner || s.needsSecondFactor) return NextResponse.json({ error: { message: "Sign in as the owner." } }, { status: 401 });
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.nextUrl.host) return NextResponse.json({ error: { message: "Bad origin." } }, { status: 403 });
  const owner = s.sub;
  // Older short names file under the standard categories instead of making near-duplicates.
  const ALIAS: Record<string, string> = { aws: "aws cloud", sre: "site reliability engineering", "platform": "platform engineering", certification: "certifications", "ai agents": "agentic ai" };
  const norm = (x: string) => { const n = x.trim().toLowerCase(); return ALIAS[n] ?? n; };
  const cats = await ownerListAll<any>(owner, "learning-categories");
  const tracks = await ownerListAll<any>(owner, "learning-tracks");
  let createdCats = 0, createdTopics = 0, filed = 0;
  const catByName = new Map(cats.map((c) => [norm(c.name), c]));
  // Existing category names from older topics become categories too, after the standard ones.
  const names = [...LEARNING_CATALOG.map((c) => c.name), ...tracks.map((t) => String(t.category ?? "")).filter(Boolean)];
  let order = cats.reduce((m, c) => Math.max(m, Number(c.order ?? 0)), 0);
  for (const name of names) {
    if (catByName.has(norm(name))) continue;
    const c = await ownerCall(owner, "POST", "/v1/learning-categories", { name, order: (order += 10) });
    catByName.set(norm(name), c); createdCats++;
  }
  for (const t of tracks) {
    if (t.categoryId) continue;
    const c = catByName.get(norm(String(t.category ?? "")));
    if (!c) continue;
    await ownerCall(owner, "PATCH", `/v1/learning-tracks/${t.id}`, { categoryId: c.id }, {}, Number(t.version));
    filed++;
  }
  const have = new Set(tracks.map((t) => norm(String(t.name))));
  for (const group of LEARNING_CATALOG) {
    const c = catByName.get(norm(group.name))!;
    for (const [i, topic] of group.topics.entries()) {
      if (have.has(norm(topic))) continue;
      await ownerCall(owner, "POST", "/v1/learning-tracks", { name: topic, category: group.name, categoryId: c.id, order: (i + 1) * 10, status: "not_started", sequenced: false, estimatedHours: 0 });
      createdTopics++;
    }
  }
  return NextResponse.json({ createdCategories: createdCats, createdTopics, filed });
}
