import type { Metadata } from "next";
import { ResetForm } from "@/components/auth/ResetForm";

export const metadata: Metadata = { title: "Reset password", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** Step 1 asks for the email; the emailed link comes back here with ?token= for step 2. */
export default async function ResetPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  return <ResetForm token={q.token ?? null} expired={q.error === "INVALID_TOKEN"} />;
}
