import { Suspense } from "react";
import { AcademyAdmin } from "./AcademyAdmin";

export const metadata = { title: "Academy" };

export default function Page() {
  return <Suspense fallback={<div className="skeleton h-72" />}><AcademyAdmin /></Suspense>;
}
