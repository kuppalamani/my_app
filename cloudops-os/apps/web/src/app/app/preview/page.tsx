import { cookies } from "next/headers";
import { PortfolioView } from "@/components/portfolio/PortfolioView";
import { groupPortfolio, type PublicItem } from "@/lib/portfolio";
import { SESSION_COOKIE } from "@/lib/auth-config";

export const dynamic = "force-dynamic";

/** Renders the portfolio from the same PUBLIC partition recruiters read, bypassing the 5-minute cache. */
export default async function Preview() {
  let res: { ok: boolean; status: number };
  let items: PublicItem[] = [];
  if (!process.env.API_BASE_URL) {
    // In-process (Vercel + Neon). /app is owner-only, enforced by middleware and the app layout.
    const { getBackend } = await import("@/lib/backend");
    try { items = (await (await getBackend()).listPublic()) as PublicItem[]; res = { ok: true, status: 200 }; } catch { res = { ok: false, status: 500 }; }
  } else {
    const token = (await cookies()).get(SESSION_COOKIE)?.value;
    const r = await fetch(`${process.env.API_BASE_URL}/v1/preview/portfolio`, { cache: "no-store", headers: token ? { authorization: `Bearer ${token}` } : {} });
    res = r;
    if (r.ok) items = ((await r.json()) as { items: PublicItem[] }).items;
  }
  return (
    <div>
      <div className="glass-card mb-4 flex flex-wrap items-center justify-between gap-3 p-4">
        <p className="text-sm"><span className="font-medium text-signal">Recruiter preview.</span> <span className="text-ink-muted">This is exactly what public visitors receive from the API, live (no cache).</span></p>
        {!res.ok && <p role="alert" className="text-sm text-[#ff9aa0]">Preview failed to load ({res.status}).</p>}
      </div>
      <div className="overflow-hidden rounded-[22px] border border-white/10">
        <PortfolioView data={groupPortfolio(items, "api")} preview />
      </div>
    </div>
  );
}
