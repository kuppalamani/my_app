import { Suspense } from "react";
import { Brands } from "./Brands";

export const metadata = { title: "Brands" };

export default function Page() {
  return <Suspense fallback={<div className="skeleton h-72" />}><Brands /></Suspense>;
}
