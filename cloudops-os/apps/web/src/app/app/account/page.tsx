import type { Metadata } from "next";
import { Account } from "./Account";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  return <Account setup={q.setup === "2fa"} />;
}
