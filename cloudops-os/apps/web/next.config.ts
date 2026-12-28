import type { NextConfig } from "next";

if (process.env.NODE_ENV === "production" && process.env.DEV_AUTH_BYPASS === "true") {
  throw new Error("DEV_AUTH_BYPASS must never be set for a production build.");
}

const dev = process.env.NODE_ENV === "development";
const apiOrigin = process.env.NEXT_PUBLIC_API_ORIGIN ?? "";

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${dev ? "'unsafe-eval'" : ""} https://challenges.cloudflare.com https://www.youtube.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://i.ytimg.com",
  "font-src 'self'",
  `connect-src 'self' ${apiOrigin} ${dev ? "ws:" : ""}`,
  "frame-src https://challenges.cloudflare.com https://www.youtube-nocookie.com https://www.youtube.com",
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

// Only the checkout page may load the payment provider's script and window.
const checkoutCsp = csp
  .replace("script-src 'self'", "script-src 'self' https://checkout.razorpay.com https://cdn.razorpay.com")
  .replace("img-src 'self'", "img-src 'self' https://*.razorpay.com")
  .replace("connect-src 'self'", "connect-src 'self' https://*.razorpay.com")
  .replace("frame-src ", "frame-src https://*.razorpay.com ");

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Vercel builds its own output; "standalone" is for container hosting.
  ...(process.env.VERCEL ? {} : { output: "standalone" as const }),
  transpilePackages: ["@cloudops/core", "@cloudops/api"],
  serverExternalPackages: ["pg", "@electric-sql/pglite"],
  // The API package is TypeScript written with Node-style ".js" import paths; resolve them to .ts.
  webpack(cfg) {
    cfg.resolve.extensionAlias = { ...(cfg.resolve.extensionAlias ?? {}), ".js": [".ts", ".tsx", ".js"], ".mjs": [".mts", ".mjs"] };
    return cfg;
  },
  // The public portfolio is on GitHub Pages; old public case-study links go there too.
  async redirects() {
    return [{ source: "/projects/:path*", destination: process.env.PORTFOLIO_URL || "https://kuppalamani.github.io", permanent: false }];
  },
  async headers() {
    return [{
      // The service worker must always be fetched fresh so updates reach installed phones.
      source: "/sw.js",
      headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Service-Worker-Allowed", value: "/" }],
    }, {
      // Private files set their own stricter sandbox policy.
      source: "/((?!api/files/).*)",
      headers: [{ key: "Content-Security-Policy", value: csp }],
    }, {
      source: "/store/:slug/buy",
      headers: [{ key: "Content-Security-Policy", value: checkoutCsp }],
    }, {
      // The download link is a key: don't pass it on to other sites or keep it in caches.
      source: "/store/order",
      headers: [{ key: "Cache-Control", value: "private, no-store" }, { key: "X-Robots-Tag", value: "noindex" }],
    }, {
      source: "/(.*)",
      headers: [
        { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        { key: "X-Frame-Options", value: "DENY" },
      ],
    }];
  },
};
export default config;
