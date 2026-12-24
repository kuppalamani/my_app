import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { currentSession, githubLoginEnabled } from "@/lib/session";
import { sanitizeNext } from "@/lib/auth-config";
import { LoginForm } from "@/components/auth/LoginForm";
import { ownerUserId } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const next = sanitizeNext(q.next ?? null);
  const session = await currentSession(await headers());
  if (session?.isOwner && !session.dev) redirect(next);
  const notice = q.verified ? "Email confirmed. Sign in to continue."
    : q.reset ? "Password changed. Sign in with your new password."
    : q.signedout ? "You're signed out."
    : q.github === "off" ? "GitHub sign-in is switched off. Use your email and password or a passkey."
    : q.error === "INVALID_TOKEN" ? "That link has expired. Ask for a new one." : null;
  // Before email sign-in exists, the only way in is GitHub, once, to create the owner account.
  const firstTime = !(await ownerUserId().catch(() => "unknown"));
  return <LoginForm next={firstTime ? "/app/account" : next} github={githubLoginEnabled()} notice={notice} firstTime={firstTime} />;
}
