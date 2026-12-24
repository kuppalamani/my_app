import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { gradeQuestion } from "@cloudops/core";
import { getQuestions } from "@/lib/academy-public";

export const dynamic = "force-dynamic";

const Body = z.object({ answers: z.array(z.object({ id: z.string().max(64), picked: z.array(z.string().max(8)).max(8) })).min(1).max(100) });

/** Grades answers against published questions on the server. No cookie, no account, nothing stored. */
export async function POST(req: NextRequest) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: { message: "Send your answers as a list." } }, { status: 400 });
  const byId = new Map((await getQuestions()).map((q) => [q.id, q]));
  const results = parsed.data.answers.flatMap(({ id, picked }) => {
    const q = byId.get(id);
    if (!q) return [];
    return [{
      id, picked, correct: gradeQuestion(q, picked),
      options: q.options.map((o) => ({ id: o.id, text: o.text, correct: !!o.correct, why: o.why ?? "" })),
      explanation: q.explanation ?? "", reference: q.reference ?? "",
    }];
  });
  return NextResponse.json({ results }, { headers: { "cache-control": "no-store" } });
}
