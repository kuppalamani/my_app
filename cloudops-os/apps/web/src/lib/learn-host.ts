/**
 * The learning site on its own domain. Set LEARN_HOST (for example learn.example.com) and the
 * same deployment answers there with only the public site: lessons, quizzes, labs and the store.
 * The private workspace, sign-in and owner API do not exist on that host.
 */
export const learnHost = () => (process.env.LEARN_HOST ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");

const PUBLIC_PATHS = [/^\/academy(\/|$)/, /^\/store(\/|$)/, /^\/api\/academy(\/|$)/, /^\/api\/store(\/|$)/, /^\/(robots\.txt|sitemap\.xml|favicon\.ico)$/];
export type LearnRoute = { do: "home" } | { do: "allow" } | { do: "block" } | { do: "move"; to: string } | { do: "continue" };

/** What to do with a request, given the host it came to. "continue" means the normal sign-in rules apply. */
export function learnRoute(host: string | null, path: string, search = "", target = learnHost()): LearnRoute {
  if (!target) return { do: "continue" };
  if ((host ?? "").toLowerCase() === target) {
    if (path === "/") return { do: "home" };
    return PUBLIC_PATHS.some((re) => re.test(path)) ? { do: "allow" } : { do: "block" };
  }
  // One address for each public page, so links and search results don't split between two domains.
  if (/^\/(academy|store)(\/|$)/.test(path)) return { do: "move", to: `https://${target}${path}${search}` };
  return { do: "continue" };
}
