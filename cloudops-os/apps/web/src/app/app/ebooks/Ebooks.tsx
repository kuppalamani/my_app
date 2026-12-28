"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CERT_OUTLINES, EBOOK_STATUS_LABEL, slugify, starterEbook, type EbookStatus } from "@cloudops/core";
import { api, type Rec } from "@/lib/api";
import { Dialog } from "@/components/app/Dialog";
import { useToast } from "@/components/app/Toaster";
import { coverDataUrl } from "@/lib/ebooks/cover";

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
export const isPublic = (r: Rec) => r.visibility === "public" && !!r.visibilityApprovedAt;

function NewBook({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [cert, setCert] = useState("other");
  const [err, setErr] = useState<string | null>(null);
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setErr("Give the book a working title.");
    const o = CERT_OUTLINES.find((x) => x.key === cert);
    try {
      const b = await api.create("ebooks", { title: title.trim(), slug: slugify(title), cert, ...(o ? { certName: o.name, examCode: o.examCode, examGuideUrl: o.guideUrl } : {}) });
      await qc.invalidateQueries({ queryKey: ["ebooks"] });
      onClose(); router.push(`/app/ebooks/${b.id}`);
    } catch (x) { setErr(errText(x)); }
  };
  return (
    <Dialog open={open} onClose={onClose} title="New eBook">
      <form onSubmit={create} noValidate className="grid gap-3">
        <div><label htmlFor="nb-t" className="mb-1 block text-sm text-ink-muted">Working title</label><input id="nb-t" className="field" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
        <div><label htmlFor="nb-c" className="mb-1 block text-sm text-ink-muted">Certification</label>
          <select id="nb-c" className="field" value={cert} onChange={(e) => setCert(e.target.value)}>{CERT_OUTLINES.map((o) => <option key={o.key} value={o.key}>{o.name} ({o.examCode})</option>)}<option value="other">Another certification or topic</option></select></div>
        {err && <p role="alert" className="text-sm text-danger-ink">{err}</p>}
        <div className="flex justify-end gap-2"><button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button><button className="btn btn-primary">Create</button></div>
      </form>
    </Dialog>
  );
}

export function Ebooks() {
  const qc = useQueryClient();
  const toast = useToast();
  const books = useQuery({ queryKey: ["ebooks"], queryFn: () => api.listAll("ebooks") });
  const chapters = useQuery({ queryKey: ["ebook-chapters-all"], queryFn: () => api.listAll("ebook-chapters") });
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const list = [...(books.data ?? [])].sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
  const missing = CERT_OUTLINES.filter((o) => !list.some((b) => b.examCode === o.examCode));

  const addOutlines = async () => {
    let made = 0;
    try {
      for (const o of missing) {
        setBusy(`Adding ${o.examCode}…`);
        const { ebook, chapters: chs } = starterEbook(o, today());
        const b = await api.create("ebooks", ebook);
        for (const c of chs) await api.create("ebook-chapters", { ...c, ebookId: b.id });
        made++;
      }
      toast({ kind: "ok", text: `${made} draft book${made === 1 ? "" : "s"} added. Nothing is in the store until you publish.` });
    } catch (x) { toast({ kind: "error", text: `${made} added, then: ${errText(x)}` }); }
    setBusy(null);
    await Promise.all([qc.invalidateQueries({ queryKey: ["ebooks"] }), qc.invalidateQueries({ queryKey: ["ebook-chapters-all"] })]);
  };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-ink-muted">{books.data ? `${list.length} books · ${list.filter(isPublic).length} in the store` : "Loading…"}</p>
          <h1 className="text-2xl font-semibold">eBooks</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className="btn btn-quiet" href="/app/ebooks/intake">Add questions</Link>
          <Link className="btn btn-quiet" href="/app/ebooks/orders">Orders</Link>
          <a className="btn btn-quiet" href="/store" target="_blank" rel="noopener noreferrer">Open /store</a>
          <button className="btn btn-primary" onClick={() => setAdding(true)}>New eBook</button>
        </div>
      </div>
      {books.isError && <p role="alert" className="glass-card mt-4 p-4 text-danger-ink">Could not load: {errText(books.error)}</p>}
      {books.isLoading && <div className="skeleton mt-6 h-72" />}
      {books.data && missing.length > 0 && (
        <div className="glass-card mt-5 flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-sm"><b>Start from the exam outlines.</b> Adds a private draft for {missing.map((o) => o.examCode).join(", ")}: one chapter per official exam domain (weights checked on 25 Dec 2026), architecture scenarios, original practice questions, revision notes and a mock exam.</p>
          <button className="btn btn-quiet" disabled={!!busy} onClick={addOutlines}>{busy ?? `Add ${missing.length} outline${missing.length === 1 ? "" : "s"}`}</button>
        </div>
      )}
      {books.data && (
        <ul className="mt-5 grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr))]">
          {list.map((b) => {
            const chs = (chapters.data ?? []).filter((c) => c.ebookId === b.id);
            const fin = chs.filter((c) => c.status === "final").length;
            const pct = chs.length ? Math.round((fin / chs.length) * 100) : 0;
            return (
              <li key={b.id}>
                <Link href={`/app/ebooks/${b.id}`} className="glass-card grid h-full grid-cols-[96px_1fr] gap-4 p-4 hover:border-line-hover">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={coverDataUrl(b as never)} alt="" className="w-24 rounded-[6px] shadow-sm" />
                  <span className="grid content-start gap-1">
                    <span className="font-semibold leading-snug">{b.title}</span>
                    <span className="text-xs text-ink-muted">{b.examCode ?? "No exam"} · {EBOOK_STATUS_LABEL[b.status as EbookStatus]} · {b.currentVersion ? `v${b.currentVersion}` : "not released"}</span>
                    <span className="mt-2 text-xs text-ink-muted">{fin} of {chs.length} chapters final</span>
                    <span className="h-2 rounded-full bg-tint"><span className="block h-2 rounded-full bg-signal" style={{ width: `${pct}%` }} /></span>
                    <span className={`mt-1 text-xs ${isPublic(b) ? "text-ok" : "text-ink-faint"}`}>{isPublic(b) ? "Shown in store" : "Private"}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {books.data && !list.length && !missing.length && <p className="glass-card mt-5 p-6 text-center text-ink-muted">No books yet.</p>}
      <p className="mt-6 text-xs text-ink-faint">Nothing can be bought until you open the store on the Orders page. Questions must be your own original practice material, never real exam questions.</p>
      <NewBook open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}
