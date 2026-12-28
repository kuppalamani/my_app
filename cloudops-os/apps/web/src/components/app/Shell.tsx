"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { dayInTz, isDue, nextShift } from "@cloudops/core";
import { api, type Rec } from "@/lib/api";
import { MODULES } from "./modules";
import { CommandPalette } from "./CommandPalette";
import { Toaster } from "./Toaster";
import { Icon } from "./icons";
import { Mark } from "./Mark";
import { Assistant } from "./Assistant";
import { useTheme } from "./ThemeSwitch";

const TZ = "Asia/Kolkata";

const SIDEBAR: Array<{ name: string; items: Array<{ href: string; label: string }> }> = [
  { name: "Main menu", items: [{ href: "/app", label: "Dashboard" }, { href: "/app/roster", label: "Roster" }, { href: "/app/goals", label: "Goals" }, { href: "/app/learning", label: "Learning" }, { href: "/app/notifications", label: "Alerts" }, { href: "/app/finops", label: "FinOps" }] },
  { name: "Career", items: [{ href: "/app/work", label: "Work log" }, { href: "/app/projects", label: "Projects" }, { href: "/app/interviews", label: "Interview vault" }] },
  { name: "Create", items: [{ href: "/app/brands", label: "Brands" }, { href: "/app/creator", label: "Creator studio" }, { href: "/app/social", label: "Social studio" }, { href: "/app/prompts", label: "Prompts" }] },
  { name: "Teach and sell", items: [{ href: "/app/academy", label: "Academy" }, { href: "/app/ebooks", label: "eBooks" }, { href: "/app/ebooks/intake", label: "Question intake" }, { href: "/app/ebooks/orders", label: "Book orders" }] },
];
const FLAT = SIDEBAR.flatMap((g) => g.items);
const LEARN_URL = process.env.NEXT_PUBLIC_LEARN_URL || "/academy";

const fmtIn = (mins: number) => `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, "0")}m`;
const remember = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage may be off */ } };
const recall = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };

/** The learning categories and their topics, straight from the Learning module. */
function LearningPaths({ onPick }: { onPick?: () => void }) {
  const cats = useQuery({ queryKey: ["learning-categories"], queryFn: () => api.listAll("learning-categories") });
  const tracks = useQuery({ queryKey: ["learning-tracks-all"], queryFn: () => api.listAll("learning-tracks") });
  const [open, setOpen] = useState<string | null>(null);
  const list = [...(cats.data ?? [])].sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
  if (!list.length) return null;
  return (
    <div>
      <p className="px-3 pb-1.5 text-[11px] font-medium uppercase tracking-wide text-ink-faint">My learning path</p>
      <ul className="grid grid-cols-1 gap-0.5">
        {list.map((c) => {
          const on = open === c.id;
          const ts = (tracks.data ?? []).filter((t) => t.categoryId === c.id && !t.parentTopicId).sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
          return (
            <li key={c.id}>
              <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : c.id)} className={`side-item flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-sm ${on ? "is-open" : ""}`}>
                <Icon name="/app/ebooks" size={18} /><span className="min-w-0 flex-1 truncate">{c.name}</span><Icon name="chevron" size={15} className="ws-chev" />
              </button>
              <div className={`ws-acc ${on ? "is-open" : ""}`}><div>
                <ul className="mb-1 ml-[21px] grid border-l border-dashed border-line-strong pl-3">
                  {ts.slice(0, 8).map((t) => <li key={t.id}><Link href={`/app/learning?topic=${t.id}`} onClick={onPick} className="block truncate rounded-lg px-2 py-1.5 text-[13px] text-ink-muted hover:bg-tint-strong hover:text-ink">{t.name}</Link></li>)}
                  <li><Link href="/app/learning" onClick={onPick} className="block rounded-lg px-2 py-1.5 text-[13px] font-medium text-signal hover:bg-tint-strong">{ts.length > 8 ? `All ${ts.length} topics` : ts.length ? "Open in Learning" : "Add topics"}</Link></li>
                </ul>
              </div></div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Sidebar({ current, badges, email, rail, onRail, onPick }: { current?: string; badges: Record<string, number>; email?: string; rail?: boolean; onRail?: () => void; onPick?: () => void }) {
  const foot = "side-item flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-sm";
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className={`flex items-center gap-2.5 px-4 pb-3 pt-4 ${rail ? "flex-col" : ""}`}>
        <Link href="/app" onClick={onPick} className="flex min-w-0 flex-1 items-center gap-2.5" aria-label="Mani workspace, dashboard"><Mark />{!rail && <span className="truncate text-lg font-semibold tracking-tight">Mani</span>}</Link>
        {onRail && <button type="button" onClick={onRail} aria-label={rail ? "Expand sidebar" : "Collapse sidebar"} title={rail ? "Expand sidebar" : "Collapse sidebar"} className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-tint-strong hover:text-ink"><Icon name="panel" size={18} className={rail ? "rotate-180" : ""} /></button>}
      </div>
      <div className="border-b border-line px-4 pb-4">
        <Link href="/app/account" onClick={onPick} aria-label="Account settings" className={`flex items-center gap-3 rounded-2xl border border-line p-1.5 hover:border-line-hover ${rail ? "justify-center border-transparent p-0" : ""}`}>
          <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-tint-strong text-sm font-semibold">MK</span>
          {!rail && <span className="min-w-0 flex-1 leading-tight"><span className="block truncate text-sm font-medium">Manikanta</span><span className="block truncate text-xs text-ink-muted">{email ?? "Account settings"}</span></span>}
        </Link>
      </div>
      <nav aria-label="Modules" className="ws-scroll grid min-h-0 flex-1 grid-cols-1 content-start gap-5 overflow-y-auto px-4 py-4">
        {SIDEBAR.map((g) => (
          <div key={g.name}>
            {!rail && <p className="px-3 pb-1.5 text-[11px] font-medium uppercase tracking-wide text-ink-faint">{g.name}</p>}
            <ul className="grid grid-cols-1 gap-0.5" aria-label={g.name}>
              {g.items.map((m) => {
                const on = m.href === current, count = badges[m.href] ?? 0;
                return (
                  <li key={m.href}>
                    <Link href={m.href} onClick={onPick} aria-current={on ? "page" : undefined} aria-label={rail || count ? `${m.label}${count ? `, ${count} waiting` : ""}` : undefined} title={rail ? m.label : undefined}
                      className={`side-item relative flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm ${on ? "is-on" : ""} ${rail ? "justify-center px-0" : ""}`}>
                      <Icon name={m.href} size={18} />
                      {!rail && <span className="min-w-0 flex-1 truncate">{m.label}</span>}
                      {!!count && (rail ? <span aria-hidden className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-signal" /> : <span aria-hidden className="side-count rounded-full px-2 text-[11px] font-semibold tabular-nums">{count > 99 ? "99+" : count}</span>)}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        {!rail && <LearningPaths onPick={onPick} />}
      </nav>
      <div className="grid gap-0.5 border-t border-line px-4 py-3">
        <a href={LEARN_URL} target="_blank" rel="noopener noreferrer" className={`${foot} ${rail ? "justify-center px-0" : ""}`} aria-label="Open the learning site in a new tab"><Icon name="globe" size={18} />{!rail && "Learning site"}</a>
        <Link href="/app/account" onClick={onPick} aria-current={current === "/app/account" ? "page" : undefined} aria-label="Settings" className={`${foot} ${current === "/app/account" ? "is-on" : ""} ${rail ? "justify-center px-0" : ""}`}><Icon name="settings" size={18} />{!rail && "Settings"}</Link>
        <form action="/auth/logout" method="post"><button aria-label="Log out" className={`flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-sm text-critical hover:bg-danger-bg ${rail ? "justify-center px-0" : ""}`}><Icon name="signout" size={18} />{!rail && "Log out"}</button></form>
      </div>
    </div>
  );
}

function Frame({ children, email, dev, needsSecondFactor }: { children: React.ReactNode; email?: string; dev?: boolean; needsSecondFactor?: boolean }) {
  const path = usePathname();
  const home = path === "/app";
  const current = path === "/app/account" ? path : FLAT.find((m) => m.href === path)?.href ?? FLAT.find((m) => m.href !== "/app" && path.startsWith(`${m.href}/`))?.href;
  const label = path === "/app/account" ? "Settings" : MODULES.find((m) => m.href === current)?.label ?? "Workspace";
  const [menu, setMenu] = useState(false);
  const [rail, setRail] = useState(false);
  /** Beside the dashboard on wide screens; a drawer everywhere else. */
  const [docked, setDocked] = useState(true);
  const [drawer, setDrawer] = useState(false);
  const [wide, setWide] = useState(false);
  const [theme, toggleTheme] = useTheme();
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => { setMenu(false); setDrawer(false); scroller.current?.scrollTo(0, 0); }, [path]);
  useEffect(() => {
    setRail(recall("ws-rail") === "1"); setDocked(recall("ws-assistant") !== "0");
    const m = window.matchMedia("(min-width: 1280px)");
    const on = () => setWide(m.matches);
    on(); m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  useEffect(() => {
    if (!menu && !drawer) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setMenu(false); setDrawer(false); } };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [menu, drawer]);
  const canDock = wide && home && !needsSecondFactor;
  const showDock = canDock && docked;
  const setDock = useCallback((v: boolean) => { setDocked(v); remember("ws-assistant", v ? "1" : "0"); }, []);
  const toggleAssistant = () => (canDock ? setDock(!docked) : setDrawer((v) => !v));

  // Badges and the next shift, sharing the cache with the screens that show the same data.
  // The clock starts after the first paint, so the server and the browser render the same header.
  const [mounted, setMounted] = useState(false);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { setMounted(true); setNow(new Date()); const t = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(t); }, []);
  const today = dayInTz(now, TZ);
  const questions = useQuery({ queryKey: ["interview-questions"], queryFn: () => api.listAll("interview-questions") });
  const posts = useQuery({ queryKey: ["social-posts"], queryFn: () => api.listAll("social-posts") });
  const finops = useQuery({ queryKey: ["finops"], queryFn: api.finops.summary });
  const goals = useQuery({ queryKey: ["goals"], queryFn: () => api.listAll("goals") });
  const projects = useQuery({ queryKey: ["projects"], queryFn: () => api.listAll("projects") });
  const roster = useQuery({ queryKey: ["roster"], queryFn: async () => (await api.listAll("roster")) as Array<Rec & { date: string; status: string }> });
  const badges: Record<string, number> = {
    "/app/interviews": (questions.data ?? []).filter((q) => isDue(q as never, today)).length,
    "/app/social": (posts.data ?? []).filter((p) => p.status === "review" || p.status === "draft").length,
    "/app/finops": finops.data?.summary?.spikes.length ?? 0,
    "/app/goals": (goals.data ?? []).filter((g) => g.status === "in_progress" || g.status === "not_started").length,
    "/app/projects": (projects.data ?? []).filter((p) => !p.archived).length,
  };
  const up = nextShift(roster.data ?? [], now);
  const mins = up ? Math.max(0, Math.round((up.start.getTime() - now.getTime()) / 60000)) : 0;
  const stamp = now.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TZ }).replace(",", "");
  const iconBtn = "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line text-ink hover:border-line-hover";

  return (
    <div className="ws-frame relative z-10 md:h-dvh md:p-3">
      <div className="ws-window flex min-h-dvh md:h-full md:min-h-0">
        <aside className={`hidden shrink-0 border-r border-line transition-[width] duration-200 md:block ${rail ? "w-[76px]" : "w-[262px]"}`} aria-label="Workspace">
          <Sidebar current={current} badges={badges} email={email} rail={rail} onRail={() => { setRail(!rail); remember("ws-rail", rail ? "0" : "1"); }} />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-40 flex min-h-[68px] items-center gap-2 border-b border-line bg-midnight px-3 sm:gap-3 sm:px-5">
            <button className={`${iconBtn} md:hidden`} onClick={() => setMenu(true)} aria-label="Open menu"><Icon name="menu" size={18} /></button>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
              <Link href="/app" className="hidden text-ink-muted hover:text-ink sm:inline">Workspace</Link><span aria-hidden className="hidden text-ink-faint sm:inline">/</span>
              <span aria-current="page" className="truncate rounded-lg bg-tint-strong px-2.5 py-1 font-medium">{label}</span>
            </nav>
            <p className="hidden min-w-0 truncate text-xs text-ink-muted 2xl:block">
              {mounted ? `${stamp} IST` : "\u00a0"}
              {mounted && up && <> · {up.inProgress ? <>on shift until <b className="text-signal">{String(up.shift.endTime ?? "")}</b></> : <>next shift <b className="text-signal">{String(up.shift.startTime ?? "")}</b> in {fmtIn(mins)}</>}</>}
            </p>
            <div className="ml-auto flex items-center gap-2">
              {dev && <span className="hidden text-xs text-warn lg:inline">Local dev sign-in</span>}
              <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("open-command-palette", { detail: {} }))} aria-label="Search and commands" className="flex h-11 items-center gap-2 rounded-xl border border-line px-3 text-sm text-ink-muted hover:border-line-hover hover:text-ink">
                <Icon name="search" size={17} /><span className="hidden lg:inline">Search</span><kbd className="hidden rounded-md bg-tint-strong px-1.5 font-sans text-[11px] lg:inline">Ctrl K</kbd>
              </button>
              <button type="button" onClick={toggleTheme} className={`${iconBtn} hidden sm:flex`} aria-label={theme === "light" ? "Switch to dark theme" : "Switch to light theme"}><Icon name={theme === "light" ? "moon" : "sun"} size={18} /></button>
              <Link href="/app/notifications" className={`${iconBtn} hidden sm:flex`} aria-label="Alerts"><Icon name="/app/notifications" size={18} /></Link>
              {!needsSecondFactor && <button type="button" onClick={toggleAssistant} aria-expanded={showDock || drawer} className={`flex h-11 items-center gap-2 rounded-xl border px-3 text-sm font-medium ${showDock || drawer ? "border-signal bg-m-blue-bg text-signal" : "border-line hover:border-line-hover"}`}><Icon name="spark" size={17} /><span className="hidden sm:inline">Assistant</span><span className="sr-only sm:hidden">Assistant</span></button>}
            </div>
          </header>
          <div className="flex min-h-0 flex-1">
            <div id="ws-scroll" ref={scroller} className="ws-scroll min-w-0 flex-1 md:overflow-y-auto">
              {needsSecondFactor && <p role="alert" className="mx-4 mt-4 rounded-xl border border-warn-line bg-warn-bg px-3 py-2 text-sm"><b className="text-warn">Security step needed.</b> Add an authenticator app or a passkey here to open the rest of the workspace.</p>}
              <main id="main" className={home ? "min-w-0" : "mx-auto min-w-0 max-w-[1320px] px-4 pb-12 pt-5 sm:px-6"}>{children}</main>
            </div>
            {showDock && <aside aria-label="Assistant" className="w-[340px] shrink-0 border-l border-line 2xl:w-[380px]"><Assistant onClose={() => setDock(false)} /></aside>}
          </div>
        </div>
      </div>

      {(menu || drawer) && <div className="scrim" onClick={() => { setMenu(false); setDrawer(false); }} aria-hidden />}
      {menu && (
        <aside className="fixed inset-y-0 left-0 z-[61] w-[290px] max-w-[88vw] bg-midnight md:hidden" aria-label="Workspace menu">
          <button onClick={() => setMenu(false)} aria-label="Close menu" className="absolute right-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-xl hover:bg-tint-strong"><Icon name="close" size={18} /></button>
          <Sidebar current={current} badges={badges} email={email} onPick={() => setMenu(false)} />
        </aside>
      )}
      {drawer && <aside aria-label="Assistant" className="fixed inset-y-0 right-0 z-[61] w-[400px] max-w-[100vw] border-l border-line bg-abyss"><Assistant onClose={() => setDrawer(false)} /></aside>}
    </div>
  );
}

export function Shell(props: { children: React.ReactNode; email?: string; dev?: boolean; needsSecondFactor?: boolean }) {
  const [qc] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } } }));
  return (
    <QueryClientProvider client={qc}>
      <Toaster>
        <Frame {...props} />
        <CommandPalette />
      </Toaster>
    </QueryClientProvider>
  );
}
