import { Suspense } from "react";
import { Goals } from "./Goals";
export default function Page() {
  return <Suspense fallback={<div className="skeleton h-40" />}><Goals /></Suspense>;
}
