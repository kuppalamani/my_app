import type { MetadataRoute } from "next";

/** Makes Mani (My Workspace) installable on Android, iPhone and desktop, opening straight into the workspace. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/app",
    name: "Mani · My Workspace",
    short_name: "Mani",
    description: "Manikanta's private workspace: roster, learning, career, content and FinOps.",
    start_url: "/app?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0d1117",
    theme_color: "#0d1117",
    categories: ["productivity", "education"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Roster", url: "/app/roster", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Learning", url: "/app/learning", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Interview practice", url: "/app/interviews", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
