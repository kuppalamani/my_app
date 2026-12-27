import { Suspense } from "react";
import { LearningHub } from "./LearningHub";

export const metadata = { title: "Learning" };

export default function Page() {
  return <Suspense fallback={<div className="skeleton h-40" />}><LearningHub /></Suspense>;
}
