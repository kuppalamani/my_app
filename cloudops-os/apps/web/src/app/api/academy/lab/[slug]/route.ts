import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { LAB_SOLUTION_FIELDS, gradeLab } from "@cloudops/core";
import { getScenarioFull } from "@/lib/academy-public";

export const dynamic = "force-dynamic";

const Body = z.object({ picked: z.array(z.number().int().min(0).max(7)).max(8) });

/** Scores the learner's root-cause picks and only then returns the full solution. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = await getScenarioFull(slug);
  if (!s) return NextResponse.json({ error: { message: "That scenario isn't published." } }, { status: 404 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: { message: "Pick at least one cause." } }, { status: 400 });
  const rootCauses = (s.rootCauses ?? []) as Array<{ cause: string; correct?: boolean; why?: string }>;
  const solution: Record<string, unknown> = {};
  for (const k of LAB_SOLUTION_FIELDS) solution[k] = s[k];
  return NextResponse.json({ ...gradeLab(rootCauses, parsed.data.picked), picked: parsed.data.picked, solution }, { headers: { "cache-control": "no-store" } });
}
