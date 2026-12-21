import { Suspense } from "react";
import { Work } from "./Work";

export const metadata = { title: "My work" };

export default function Page() {
  return <Suspense fallback={<div className="skeleton h-40" />}><Work /></Suspense>;
}
