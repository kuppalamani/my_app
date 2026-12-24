import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { currentSession } from "@/lib/session";
import { Shell } from "@/components/app/Shell";

export const metadata: Metadata = { title: "Workspace", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** Server-side guard in addition to middleware: the private tree never renders without an owner session. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await currentSession(await headers());
  if (!session) redirect("/login?next=/app");
  if (!session.isOwner) redirect("/?denied=1");
  // Password-only owner sessions can reach the account page alone until a second factor is added.
  const path = (await headers()).get("x-pathname") ?? "";
  if (session.needsSecondFactor && !path.startsWith("/app/account")) redirect("/app/account?setup=2fa");
  return <Shell email={session.email} dev={session.dev} needsSecondFactor={session.needsSecondFactor}>{children}</Shell>;
}
