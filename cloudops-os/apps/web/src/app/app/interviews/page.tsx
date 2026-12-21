import { Suspense } from "react";
import { Interviews } from "./Interviews";

export const metadata = { title: "Interview vault" };

export default function Page() {
  return <Suspense fallback={<div className="skeleton h-40" />}><Interviews /></Suspense>;
}
