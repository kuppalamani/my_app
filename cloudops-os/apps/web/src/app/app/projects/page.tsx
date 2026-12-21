import { Suspense } from "react";
import { Projects } from "./Projects";

export const metadata = { title: "Projects" };

export default function Page() {
  return <Suspense fallback={<div className="skeleton h-40" />}><Projects /></Suspense>;
}
