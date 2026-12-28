import "server-only";
import { learnHost } from "./learn-host";

/** Public address of the learning site, for links in emails and search engines. */
export const learnOrigin = () => (learnHost() ? `https://${learnHost()}` : (process.env.APP_ORIGIN || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")).replace(/\/$/, ""));
