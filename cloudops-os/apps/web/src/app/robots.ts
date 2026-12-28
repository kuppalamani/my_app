import type { MetadataRoute } from "next";
import { learnOrigin } from "@/lib/learn-origin";

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: ["/academy", "/store"], disallow: ["/app", "/api", "/login", "/store/order", "/academy/progress"] }, sitemap: `${learnOrigin()}/sitemap.xml` };
}
