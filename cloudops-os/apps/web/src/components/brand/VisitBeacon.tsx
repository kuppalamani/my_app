"use client";

import { useEffect } from "react";

/** Counts one visit to /cloud with its ?src= tag. Sends no cookie or ID; nothing is stored in the browser. */
export function VisitBeacon({ page }: { page: "cloud" }) {
  useEffect(() => {
    const src = new URLSearchParams(location.search).get("src") ?? "";
    const body = JSON.stringify({ page, src });
    try {
      if (!navigator.sendBeacon?.("/api/public/visit", new Blob([body], { type: "application/json" })))
        fetch("/api/public/visit", { method: "POST", body, headers: { "content-type": "application/json" }, credentials: "omit", keepalive: true }).catch(() => undefined);
    } catch { /* counting is best effort */ }
  }, [page]);
  return null;
}
