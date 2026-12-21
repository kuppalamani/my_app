import { Suspense } from "react";
import { Learning } from "./Learning";

export const metadata = { title: "Learning" };

export default function Page() {
  return <Suspense fallback={<div className="skeleton h-40" />}><Learning /></Suspense>;
}
