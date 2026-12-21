import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { verifySession } from "@/lib/session";
import { SESSION_COOKIE } from "@/lib/auth-config";
import { Shell } from "@/components/app/Shell";

export const metadata: Metadata = { title: "Workspace", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** Server-side guard in addition to middleware: the private tree never renders without an owner session. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) redirect("/auth/login?next=/app");
  if (!session.isOwner) redirect("/?denied=1");
  return <Shell email={session.email} dev={session.dev}>{children}</Shell>;
}
