import { Suspense } from "react";
import { Book } from "./Book";

export const metadata = { title: "eBook" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Suspense fallback={<div className="skeleton h-80" />}><Book id={id} /></Suspense>;
}
