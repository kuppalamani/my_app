"use client";

import { useEffect } from "react";

/** Registers the service worker once the page has loaded. Production only, so dev reloads stay fresh. */
export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    // The kids page stays free of anything that persists in the browser.
    if (location.pathname.startsWith("/kids")) return;
    const go = () => navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
    if (document.readyState === "complete") go(); else window.addEventListener("load", go, { once: true });
  }, []);
  return null;
}
