import Link from "next/link";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** Your public portfolio lives elsewhere (GitHub Pages); this app is the private workspace at /app. */
const PORTFOLIO_URL = process.env.PORTFOLIO_URL || "https://kuppalamani.github.io";

const MESSAGES: Record<string, { title: string; body: string }> = {
  denied: { title: "This workspace is private", body: "Only its owner can sign in. You're welcome to visit the portfolio instead." },
  expired: { title: "Sign-in took too long", body: "The sign-in link expired. Try again." },
  failed: { title: "Sign-in didn't finish", body: "GitHub didn't confirm the sign-in. Try again." },
};

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const key = q.denied ? "denied" : q.login === "expired" ? "expired" : q.login === "failed" ? "failed" : null;
  // Everyone else goes straight to the real portfolio.
  if (!key) redirect(PORTFOLIO_URL);
  const m = MESSAGES[key]!;
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="glass-panel w-full max-w-md p-8 text-center">
        <h1 className="font-display text-2xl font-semibold">{m.title}</h1>
        <p className="mt-2 text-ink-muted">{m.body}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {key !== "denied" && <Link href="/auth/login?next=/app" className="btn btn-primary">Sign in again</Link>}
          <a href={PORTFOLIO_URL} className={key === "denied" ? "btn btn-primary" : "btn btn-quiet"}>Visit the portfolio</a>
        </div>
      </div>
    </main>
  );
}
