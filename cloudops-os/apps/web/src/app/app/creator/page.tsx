import { Suspense } from "react";
import { Creator } from "./Creator";

export const metadata = { title: "Creator studio" };

export default function Page() {
  return <Suspense fallback={<div className="skeleton h-40" />}><Creator /></Suspense>;
}
