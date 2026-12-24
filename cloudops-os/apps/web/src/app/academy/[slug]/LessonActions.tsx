"use client";

import { useEffect, useState } from "react";
import { loadState, update } from "@/lib/academy-local";

/** Mark complete and bookmark, kept in this browser only. */
export function LessonActions({ slug }: { slug: string }) {
  const [s, setS] = useState<{ done?: boolean; bookmarked?: boolean }>({});
  useEffect(() => {
    const read = () => setS(loadState().lessons[slug] ?? {});
    read(); window.addEventListener("cos-academy", read);
    return () => window.removeEventListener("cos-academy", read);
  }, [slug]);
  const flip = (k: "done" | "bookmarked") => update((st) => ({ ...st, lessons: { ...st.lessons, [slug]: { ...st.lessons[slug], [k]: !st.lessons[slug]?.[k], at: new Date().toISOString() } } }));
  return (
    <div className="flex flex-wrap gap-2">
      <button className={s.done ? "ac-btn" : "ac-btn-quiet"} aria-pressed={!!s.done} onClick={() => flip("done")}>{s.done ? "✓ Completed" : "Mark as complete"}</button>
      <button className="ac-btn-quiet" aria-pressed={!!s.bookmarked} onClick={() => flip("bookmarked")}>{s.bookmarked ? "★ Bookmarked" : "☆ Bookmark"}</button>
    </div>
  );
}
