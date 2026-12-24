"use client";

import { useEffect, useState } from "react";
import { loadState } from "@/lib/academy-local";

export function LabScores({ slug }: { slug: string }) {
  const [r, setR] = useState<{ score: number; max: number } | null>(null);
  useEffect(() => setR(loadState().labs[slug] ?? null), [slug]);
  return <span className="mt-auto pt-3 text-xs text-ink-faint">{r ? `Your best: ${r.score} of ${r.max}` : "Not attempted"}</span>;
}
