"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PILLARS, PLATFORM, checkPost, parseHashtags, type Platform } from "@cloudops/core";
import { api, type Rec } from "@/lib/api";
import { Dialog } from "@/components/app/Dialog";
import { useToast } from "@/components/app/Toaster";

const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
const COLUMNS = [["idea", "Ideas"], ["draft", "Drafts"], ["review", "In review"], ["approved", "Approved"], ["scheduled", "Scheduled"], ["published", "Published"]] as const;
const STATUS_LABEL: Record<string, string> = { idea: "Idea", draft: "Draft", review: "In review", approved: "Approved", scheduled: "Scheduled", publishing: "Publishing", published: "Published", failed: "Failed", archived: "Archived" };
const TYPES = [["text", "Text"], ["image", "Image"], ["carousel", "Carousel"], ["video", "Video"], ["reel", "Reel"], ["short", "Short"], ["meme", "Meme"], ["article", "Article"]] as const;
const PURPOSE_LABEL: Record<string, string> = { cloud_devops: "Cloud and DevOps", lifestyle: "Lifestyle", devops_memes: "DevOps memes", kids_brand: "Kids brand" };
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
const toLocalInput = (iso?: string) => { if (!iso) return ""; const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const fullCaption = (p: { caption?: string; hashtags?: string[]; callToAction?: string }) => [p.caption ?? "", p.callToAction ?? "", (p.hashtags ?? []).map((t) => `#${t}`).join(" ")].filter((x) => x.trim()).join("\n\n");

type Draft = { accountId: string; postType: string; pillar: string; caption: string; hashtags: string; callToAction: string; scheduledAt: string; status: string; campaignId: string };
const blank = (accountId = ""): Draft => ({ accountId, postType: "text", pillar: "", caption: "", hashtags: "", callToAction: "", scheduledAt: "", status: "draft", campaignId: "" });
const toDraft = (p: Rec): Draft => ({ accountId: p.accountId ?? "", postType: p.postType ?? "text", pillar: p.pillar ?? p.memeCategory ?? "", caption: p.caption ?? "", hashtags: (p.hashtags ?? []).map((t: string) => `#${t}`).join(" "), callToAction: p.callToAction ?? "", scheduledAt: toLocalInput(p.scheduledAt), status: p.status ?? "draft", campaignId: p.campaignId ?? "" });

function PostDialog({ draft, rec, accounts, campaigns, onClose }: { draft: Draft | null; rec: Rec | null; accounts: Rec[]; campaigns: Rec[]; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState<Draft>(draft ?? blank());
  const [seed, setSeed] = useState(draft);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (draft !== seed) { setSeed(draft); if (draft) setF(draft); setErr(null); }
  const acc = accounts.find((a) => a.id === f.accountId);
  const platform = (acc?.platform ?? "linkedin") as Platform;
  const tags = parseHashtags(f.hashtags);
  const record = { platform, accountId: f.accountId || undefined, postType: f.postType, caption: f.caption, hashtags: tags, status: f.status, scheduledAt: f.scheduledAt ? new Date(f.scheduledAt).toISOString() : undefined, publishedAt: rec?.publishedAt };
  const checks = checkPost(record);
  const lim = PLATFORM[platform];
  const used = f.caption.length + tags.reduce((a, t) => a + t.length + 2, 0);
  const set = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  const save = async (status?: string) => {
    const next = { ...f, status: status ?? f.status };
    const chk = checkPost({ ...record, status: next.status }).filter((c) => c.level === "error");
    if (!next.accountId) return setErr("Choose which account this goes to.");
    if (chk.length) return setErr(chk.map((c) => c.message).join(" "));
    setBusy(true); setErr(null);
    const data: Record<string, unknown> = { platform, accountId: next.accountId, postType: next.postType, caption: next.caption, hashtags: tags, status: next.status };
    if (next.pillar) { if (acc?.purpose === "devops_memes") data.memeCategory = next.pillar; data.pillar = next.pillar; }
    if (next.callToAction.trim()) data.callToAction = next.callToAction.trim();
    if (next.scheduledAt) data.scheduledAt = new Date(next.scheduledAt).toISOString();
    if (next.campaignId) data.campaignId = next.campaignId;
    try {
      if (rec) await api.update("social-posts", rec, data); else await api.create("social-posts", data);
      await qc.invalidateQueries({ queryKey: ["social-posts"] });
      toast({ kind: "ok", text: status === "review" ? "Sent for review." : status === "approved" ? "Approved." : status === "scheduled" ? `Scheduled for ${when(data.scheduledAt as string)}.` : "Post saved." });
      onClose();
    } catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };
  const remove = async () => { if (!rec) return; try { await api.remove("social-posts", rec.id); await qc.invalidateQueries({ queryKey: ["social-posts"] }); toast({ kind: "info", text: "Post deleted." }); onClose(); } catch (x) { setErr(errText(x)); } };

  return (
    <Dialog open={!!draft} onClose={onClose} title={rec ? "Edit post" : "New post"} wide>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="grid content-start gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label htmlFor="sp-a" className="mb-1 block text-sm text-ink-muted">Account</label>
              <select id="sp-a" className="field" value={f.accountId} onChange={(e) => setF((x) => ({ ...x, accountId: e.target.value, pillar: "" }))}><option value="">Choose…</option>{accounts.map((a) => <option key={a.id} value={a.id}>{PLATFORM[a.platform as Platform]?.label} · {a.handle}</option>)}</select></div>
            <div><label htmlFor="sp-t" className="mb-1 block text-sm text-ink-muted">Post type</label><select id="sp-t" className="field" value={f.postType} onChange={set("postType")}>{TYPES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <div><label htmlFor="sp-p" className="mb-1 block text-sm text-ink-muted">{acc?.purpose === "devops_memes" ? "Meme category" : "Content pillar"}</label>
              <select id="sp-p" className="field" value={f.pillar} onChange={set("pillar")}><option value="">None</option>{(PILLARS[acc?.purpose ?? "cloud_devops"] ?? []).map((p) => <option key={p}>{p}</option>)}</select></div>
            <div><label htmlFor="sp-c" className="mb-1 block text-sm text-ink-muted">Campaign</label><select id="sp-c" className="field" value={f.campaignId} onChange={set("campaignId")}><option value="">None</option>{campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          </div>
          <div>
            <label htmlFor="sp-cap" className="mb-1 flex justify-between text-sm text-ink-muted"><span>Caption</span><span className={used > lim.captionMax ? "text-[#ff9aa0]" : ""}>{used.toLocaleString("en-US")} / {lim.captionMax.toLocaleString("en-US")}</span></label>
            <textarea id="sp-cap" rows={6} className="field" value={f.caption} onChange={set("caption")} placeholder="Lead with the point; the first two lines are all most people see." />
          </div>
          <div><label htmlFor="sp-h" className="mb-1 block text-sm text-ink-muted">Hashtags ({tags.length})</label><input id="sp-h" className="field" placeholder="#AWS #SRE #DevOps" value={f.hashtags} onChange={set("hashtags")} /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label htmlFor="sp-cta" className="mb-1 block text-sm text-ink-muted">Call to action</label><input id="sp-cta" className="field" placeholder="What would you add?" value={f.callToAction} onChange={set("callToAction")} /></div>
            <div><label htmlFor="sp-s" className="mb-1 block text-sm text-ink-muted">Schedule for</label><input id="sp-s" type="datetime-local" className="field" value={f.scheduledAt} onChange={set("scheduledAt")} /></div>
          </div>
        </div>
        <aside className="grid content-start gap-3">
          <p className="text-sm text-ink-muted">Preview</p>
          <div className="rounded-xl border border-[#2c2c2c] bg-[#0b0b0b] p-4">
            <div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-full bg-[#1a1a1a] text-xs font-semibold">MK</span><span><span className="block text-sm font-semibold">{acc?.handle ?? "Choose an account"}</span><span className="text-xs text-ink-faint">{lim.label}</span></span></div>
            {f.postType !== "text" && f.postType !== "article" && <div className="mt-3 grid aspect-square place-items-center rounded-lg border border-dashed border-[#2c2c2c] text-xs text-ink-faint">{TYPES.find(([k]) => k === f.postType)?.[1]} goes here</div>}
            <p className="mt-3 whitespace-pre-wrap break-words text-sm">{fullCaption({ caption: f.caption, hashtags: tags, callToAction: f.callToAction }) || <span className="text-ink-faint">Your caption appears here.</span>}</p>
          </div>
          {checks.length > 0 && <ul className="grid gap-1 text-sm">{checks.map((c, i) => <li key={i} className={c.level === "error" ? "text-[#ff9aa0]" : "text-warn"}>{c.level === "error" ? "Fix: " : "Tip: "}{c.message}</li>)}</ul>}
        </aside>
      </div>
      {err && <p role="alert" className="mt-3 text-sm text-[#ff9aa0]">{err}</p>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        {rec ? <button className="btn btn-danger" onClick={remove}>Delete</button> : <span />}
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-quiet" onClick={onClose}>Cancel</button>
          <button className="btn btn-quiet" disabled={busy} onClick={() => save()}>Save as {STATUS_LABEL[f.status]?.toLowerCase()}</button>
          {["idea", "draft"].includes(f.status) && <button className="btn btn-primary" disabled={busy} onClick={() => save("review")}>Send for review</button>}
          {f.status === "review" && <button className="btn btn-primary" disabled={busy} onClick={() => save("approved")}>Approve</button>}
          {["review", "approved"].includes(f.status) && f.scheduledAt && <button className="btn btn-accent" disabled={busy} onClick={() => save("scheduled")}>Schedule</button>}
        </div>
      </div>
    </Dialog>
  );
}

function PublishDialog({ post, account, onClose }: { post: Rec | null; account?: Rec; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!post) return null;
  const pl = PLATFORM[post.platform as Platform];
  const text = fullCaption({ caption: post.caption, hashtags: post.hashtags, callToAction: post.callToAction });
  const copy = async () => { try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setErr("Couldn't copy. Select the caption and copy it yourself."); } };
  const done = async () => {
    if (link && !/^https:\/\/\S+$/.test(link)) return setErr("Paste the full post link, starting with https://, or leave it empty.");
    try {
      await api.update("social-posts", post, { status: "published", publishedAt: new Date().toISOString(), ...(link ? { publishedUrl: link } : {}) });
      await qc.invalidateQueries({ queryKey: ["social-posts"] });
      toast({ kind: "ok", text: "Marked as published." }); setLink(""); setCopied(false); onClose();
    } catch (x) { setErr(errText(x)); }
  };
  return (
    <Dialog open onClose={onClose} title={`Publish to ${pl?.label}`}>
      <p className="text-sm text-ink-muted">Direct publishing needs {pl?.label}&apos;s API connected for {account?.handle ?? "this account"}, which isn&apos;t set up. Until then, post it yourself in three steps and it&apos;s recorded here.</p>
      <ol className="mt-4 grid list-decimal gap-4 pl-5 text-sm">
        <li><p className="font-medium">Copy the caption</p><pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-[#141414] p-3 font-sans text-sm">{text}</pre>
          <button className="btn btn-quiet mt-2" onClick={copy}>{copied ? "Copied" : "Copy caption and hashtags"}</button></li>
        <li><p className="font-medium">Post it on {pl?.label}</p><a className="btn btn-quiet mt-2" href={pl?.url} target="_blank" rel="noopener noreferrer">Open {pl?.label}</a>{post.postType !== "text" && <p className="mt-1 text-ink-faint">Attach the {post.postType} there.</p>}</li>
        <li><p className="font-medium">Record it</p><label htmlFor="pb-l" className="mt-2 block text-ink-muted">Post link (optional)</label><input id="pb-l" className="field mt-1" inputMode="url" placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} /></li>
      </ol>
      {err && <p role="alert" className="mt-3 text-sm text-[#ff9aa0]">{err}</p>}
      <div className="mt-4 flex justify-end gap-2"><button className="btn btn-quiet" onClick={onClose}>Cancel</button><button className="btn btn-accent" onClick={done}>Mark as published</button></div>
    </Dialog>
  );
}

export function Social() {
  const posts = useQuery({ queryKey: ["social-posts"], queryFn: () => api.listAll("social-posts") });
  const accounts = useQuery({ queryKey: ["social-accounts"], queryFn: () => api.listAll("social-accounts") });
  const campaigns = useQuery({ queryKey: ["social-campaigns"], queryFn: () => api.listAll("social-campaigns") });
  const [acct, setAcct] = useState("all");
  const [editing, setEditing] = useState<{ d: Draft; rec: Rec | null } | null>(null);
  const [publishing, setPublishing] = useState<Rec | null>(null);
  const accs = useMemo(() => accounts.data ?? [], [accounts.data]);
  const accById = useMemo(() => new Map(accs.map((a) => [a.id, a])), [accs]);
  const list = (posts.data ?? []).filter((p) => acct === "all" || p.accountId === acct);
  const now = Date.now();
  const week = list.filter((p) => p.status === "scheduled" && p.scheduledAt && new Date(p.scheduledAt).getTime() - now < 7 * 864e5).length;
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const pubMonth = list.filter((p) => p.status === "published" && p.publishedAt && new Date(p.publishedAt) >= monthStart).length;
  const failed = list.filter((p) => p.status === "failed");
  const due = list.filter((p) => p.status === "scheduled" && p.scheduledAt && new Date(p.scheduledAt).getTime() <= now);
  // Scheduled: soonest first. Published: newest first. Everything else: most recently edited first.
  const order = (a: Rec, b: Rec) => a.status === "scheduled" ? String(a.scheduledAt).localeCompare(String(b.scheduledAt))
    : a.status === "published" ? String(b.publishedAt).localeCompare(String(a.publishedAt)) : String(b.updatedAt).localeCompare(String(a.updatedAt));

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-ink-muted">{posts.data ? `${week} scheduled this week · ${list.filter((p) => p.status === "review").length} waiting for review · ${pubMonth} published this month` : "Loading…"}</p>
          <h1 className="text-4xl font-semibold">Social studio</h1>
        </div>
        <button className="btn btn-primary" disabled={!accs.length} onClick={() => setEditing({ d: blank(acct === "all" ? accs[0]?.id ?? "" : acct), rec: null })}>New post</button>
      </div>
      <div className="-mx-1 mt-5 flex gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap" role="group" aria-label="Account">
        <button onClick={() => setAcct("all")} aria-pressed={acct === "all"} className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-sm ${acct === "all" ? "border-ink bg-ink font-semibold text-[#050505]" : "border-[#2c2c2c] text-ink-muted"}`}>All accounts</button>
        {accs.map((a) => <button key={a.id} onClick={() => setAcct(a.id)} aria-pressed={acct === a.id} className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-sm ${acct === a.id ? "border-ink bg-ink font-semibold text-[#050505]" : "border-[#2c2c2c] text-ink-muted"}`}>{PLATFORM[a.platform as Platform]?.label} · {PURPOSE_LABEL[a.purpose] ?? a.handle}</button>)}
      </div>
      {due.length > 0 && <div className="glass-card mt-4 flex flex-wrap items-center justify-between gap-3 border-[#5c1a17] p-4"><p className="text-sm"><span className="font-semibold text-signal">{due.length} scheduled post{due.length > 1 ? "s are" : " is"} due now.</span> Publish {due.length > 1 ? "them" : "it"} and mark as published.</p><button className="btn btn-accent" onClick={() => setPublishing(due[0]!)}>Publish next</button></div>}
      {failed.length > 0 && <p role="alert" className="glass-card mt-4 p-4 text-sm text-[#ff9aa0]">{failed.length} post{failed.length > 1 ? "s" : ""} failed to publish. Open {failed.length > 1 ? "them" : "it"} to retry.</p>}
      {(posts.isLoading || accounts.isLoading) && <div className="skeleton mt-6 h-80" />}
      {posts.isError && <p role="alert" className="glass-card mt-4 p-4 text-[#ff9aa0]">Posts could not load: {errText(posts.error)}</p>}
      {posts.data && (
        <div className="mt-6 flex snap-x gap-3 overflow-x-auto pb-3">
          {COLUMNS.map(([st, label]) => {
            const col = list.filter((p) => p.status === st).sort(order);
            return (
              <section key={st} className="w-[260px] shrink-0 snap-start xl:w-auto xl:min-w-0 xl:flex-1" aria-label={label}>
                <h2 className="mb-2 flex items-center justify-between px-1 text-sm font-semibold">{label}<span className="text-ink-faint">{col.length}</span></h2>
                <ul className="grid gap-2">{col.slice(0, 30).map((p) => {
                  const a = accById.get(p.accountId);
                  return (
                    <li key={p.id} className="glass-card p-3">
                      <button className="w-full text-left" onClick={() => setEditing({ d: toDraft(p), rec: p })}>
                        <span className="block text-xs text-ink-muted">{PLATFORM[p.platform as Platform]?.label} · {PURPOSE_LABEL[a?.purpose] ?? a?.handle ?? ""}{p.pillar ? ` · ${p.pillar}` : ""}</span>
                        <span className="mt-1 line-clamp-3 block text-sm">{p.caption || <span className="text-ink-faint">No caption yet</span>}</span>
                        {p.status === "scheduled" && p.scheduledAt && <span className="mt-2 block text-xs text-signal">{when(p.scheduledAt)}</span>}
                        {p.status === "published" && p.publishedAt && <span className="mt-2 block text-xs text-ok">Published {when(p.publishedAt)}</span>}
                      </button>
                      {["approved", "scheduled"].includes(p.status) && <button className="btn btn-quiet mt-2 w-full text-sm" onClick={() => setPublishing(p)}>Publish</button>}
                      {p.status === "published" && p.publishedUrl && <a className="mt-2 block text-xs text-ink-muted underline" href={p.publishedUrl} target="_blank" rel="noopener noreferrer">View post</a>}
                    </li>
                  );
                })}</ul>
                {!col.length && <p className="rounded-xl border border-dashed border-[#1f1f1f] p-3 text-xs text-ink-faint">Nothing here</p>}
              </section>
            );
          })}
        </div>
      )}
      <p className="mt-3 text-xs text-ink-faint">Publishing is manual until each platform&apos;s official API is connected: copy the caption, post it, then mark it published here. Access tokens will be stored in AWS, never in the browser.</p>
      <PostDialog draft={editing?.d ?? null} rec={editing?.rec ?? null} accounts={accs} campaigns={campaigns.data ?? []} onClose={() => setEditing(null)} />
      <PublishDialog post={publishing} account={publishing ? accById.get(publishing.accountId) : undefined} onClose={() => setPublishing(null)} />
    </div>
  );
}
