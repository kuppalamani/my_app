"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { dayInTz, isDue, nextShift } from "@cloudops/core";
import { api, type Rec } from "@/lib/api";
import { MODULES, type ModuleDef } from "./modules";
import { CommandPalette } from "./CommandPalette";
import { Toaster } from "./Toaster";
import { Icon } from "./icons";
import { useTheme } from "./ThemeSwitch";

const TZ = "Asia/Kolkata";
type Colour = "green" | "blue" | "purple" | "orange" | "red";

/** Sidebar order and colours. Numbers follow this order, and typing a number in the command bar jumps there. */
const SIDEBAR: Array<{ name: string; items: Array<{ href: string; label: string; colour: Colour }> }> = [
  { name: "today", items: [{ href: "/app", label: "dashboard", colour: "green" }, { href: "/app/roster", label: "roster", colour: "green" }, { href: "/app/notifications", label: "alerts", colour: "green" }] },
  { name: "career", items: [{ href: "/app/work", label: "work log", colour: "blue" }, { href: "/app/projects", label: "projects", colour: "blue" }, { href: "/app/interviews", label: "interview vault", colour: "blue" }] },
  { name: "growth", items: [{ href: "/app/learning", label: "learning", colour: "green" }, { href: "/app/goals", label: "goals", colour: "red" }] },
  { name: "content", items: [{ href: "/app/brands", label: "brands", colour: "purple" }, { href: "/app/academy", label: "academy", colour: "purple" }, { href: "/app/ebooks", label: "ebooks", colour: "purple" }, { href: "/app/prompts", label: "prompts", colour: "purple" }, { href: "/app/creator", label: "creator studio", colour: "purple" }, { href: "/app/social", label: "social studio", colour: "purple" }] },
  { name: "ops", items: [{ href: "/app/finops", label: "finops", colour: "orange" }] },
];
const FLAT = SIDEBAR.flatMap((g) => g.items);
const PATH_NAME: Record<string, string> = { "/app": "today", "/app/account": "account" };

/** Words the command bar understands. Anything else opens search with what was typed. */
const COMMANDS: Array<[RegExp, string, string]> = [
  [/^(account|profile|security|password|2fa|passkey)\b/i, "/app/account", "account"],
  [/^(brands?|kids|cloud|pipeline|content)\b/i, "/app/brands", "brands"],
  [/^(prompts?|prompt library)\b/i, "/app/prompts", "prompts"],
  [/^(e-?books?|books?|store|chapters?)\b/i, "/app/ebooks", "ebooks"],
  [/^(academy|lessons?|lab|scenarios?|quiz(zes)?|questions?)\b/i, "/app/academy", "academy"],
  [/^(log|learn)\b/i, "/app/learning", "learning"],
  [/^(practi[cs]e|cards?|interview)\b/i, "/app/interviews", "interview vault"],
  [/^(draft|post|social)\b/i, "/app/social", "social studio"],
  [/^(roster|shift)\b/i, "/app/roster", "roster"],
  [/^goal/i, "/app/goals?new=1", "a new goal"],
  [/^(work|incident)\b/i, "/app/work", "work log"],
  [/^(cost|finops|aws)\b/i, "/app/finops", "finops"],
];

const fmtIn = (mins: number) => `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, "0")}`;

function SidebarList({ current, badges, onPick }: { current?: string; badges: Record<string, number>; onPick?: () => void }) {
  let n = 0;
  return (
    <nav aria-label="Modules" className="grid gap-3.5">
      {SIDEBAR.map((g) => (
        <div key={g.name}>
          <p className="mb-1 px-2 text-[11px] text-ink-faint" aria-hidden># {g.name}</p>
          <ul className="grid gap-0.5" aria-label={g.name}>
            {g.items.map((m) => {
              n += 1;
              const on = m.href === current;
              const count = badges[m.href] ?? 0;
              return (
                <li key={m.href}>
                  <Link href={m.href} onClick={onPick} aria-current={on ? "page" : undefined} aria-label={count ? `${m.label}, ${count} waiting` : undefined}
                    className={`side-item side-${m.colour} flex min-h-[38px] items-center gap-2.5 rounded-lg px-2 text-[13px] ${on ? "is-on font-bold" : "hover:bg-tint-strong"}`}>
                    <span aria-hidden className="side-chip flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[7px]"><Icon name={m.href} size={14} /></span>
                    <span className="min-w-0 flex-1 truncate"><span className="text-ink-faint">{n}</span> {m.label}</span>
                    {!!count && <span aria-hidden className="side-count rounded px-1.5 text-[11px] font-bold">{count > 99 ? "99+" : count}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function DayNight() {
  const [theme, toggle] = useTheme();
  const day = theme === "light";
  return (
    <button type="button" onClick={toggle} aria-label={day ? "Switch to night theme" : "Switch to day theme"}
      className="flex min-h-9 items-center gap-2 rounded-full border border-line bg-midnight px-3 text-xs hover:border-line-hover">
      <span aria-hidden className={`relative inline-block h-5 w-[34px] rounded-full ${day ? "bg-m-orange-bg" : "bg-line"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full transition-[left] ${day ? "left-4 bg-m-orange" : "left-0.5 bg-signal"}`} />
      </span>
      {day ? "day" : "night"}
    </button>
  );
}

function CommandBar() {
  const router = useRouter();
  const [cmd, setCmd] = useState("");
  const [reply, setReply] = useState("");
  const run = (e: React.FormEvent) => {
    e.preventDefault();
    const c = cmd.trim();
    if (!c) return;
    setCmd("");
    if (c === "help" || c === "?") { setReply("try: log · practise · draft · roster · goal · cost · 1–11"); return; }
    const num = Number(c);
    if (Number.isInteger(num) && FLAT[num - 1]) { setReply(`→ ${FLAT[num - 1]!.label}`); router.push(FLAT[num - 1]!.href); return; }
    const hit = COMMANDS.find(([re]) => re.test(c));
    if (hit) { setReply(`→ ${hit[2]}`); router.push(hit[1]); return; }
    setReply("searching…");
    window.dispatchEvent(new CustomEvent("open-command-palette", { detail: { q: c } }));
  };
  return (
    <form onSubmit={run} className="flex items-center gap-2.5 rounded-[10px] border border-line bg-midnight px-3 focus-within:border-signal">
      <label htmlFor="cmd" className="font-bold text-ok">❯<span className="sr-only">Command</span></label>
      <input id="cmd" value={cmd} onChange={(e) => setCmd(e.target.value)} autoComplete="off" spellCheck={false}
        placeholder="log 2h terraform · practise · draft post · roster · 1–11"
        className="h-11 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-ink-faint" />
      <span className="hidden shrink-0 text-xs text-ink-muted sm:inline" aria-live="polite">{reply || "type help"}</span>
      <kbd className="hidden shrink-0 rounded border border-line px-1.5 text-[11px] text-ink-muted md:inline">Ctrl K</kbd>
    </form>
  );
}

function Frame({ children, email, dev, needsSecondFactor }: { children: React.ReactNode; email?: string; dev?: boolean; needsSecondFactor?: boolean }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const path = usePathname();
  const current = path === "/app/account" ? path : FLAT.find((m) => m.href === path)?.href ?? FLAT.find((m) => m.href !== "/app" && path.startsWith(m.href))?.href;
  const mod: ModuleDef | undefined = MODULES.find((m) => m.href === current);
  useEffect(() => { setMobileOpen(false); }, [path]);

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
  const where = current ? PATH_NAME[current] ?? current.replace("/app/", "") : "app";

  return (
    <div className="relative z-10 flex min-h-svh">
      <aside className="chrome sticky top-0 hidden h-svh w-[248px] shrink-0 flex-col gap-4 overflow-y-auto border-r px-3 py-4 md:flex" aria-label="Workspace">
        <Link href="/app" className="px-2 text-sm font-bold"><span className="text-ok">mani</span><span className="text-ink-faint">@</span><span className="text-signal">cloudops-os</span></Link>
        <SidebarList current={current} badges={badges} />
        <div className="mt-auto flex items-center gap-2.5 border-t border-line px-2 pt-3">
          <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-full bg-m-green-bg text-xs font-bold text-m-green">M</span>
          <Link href="/app/account" className="min-w-0 flex-1 rounded-md leading-tight hover:bg-tint-strong" aria-current={path === "/app/account" ? "page" : undefined}><span className="block truncate text-[13px]">Manikanta</span><span className="block truncate text-[11px] text-ink-faint">{email ?? "account settings"}</span></Link>
          <form action="/auth/logout" method="post"><button aria-label="Sign out" title="Sign out" className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-tint-strong hover:text-ink"><Icon name="signout" size={16} /></button></form>
        </div>
      </aside>

      <div className="min-w-0 flex-1 px-3 pb-10 pt-3 sm:px-6 sm:pt-5">
        <div className="mx-auto grid max-w-[1280px] gap-3">
          <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <button className="flex h-10 w-10 items-center justify-center rounded-lg border border-line md:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Icon name="menu" size={18} /></button>
            <p className="text-lg font-bold" title={mod?.label}>~/{where}</p>
            <p className="text-[13px] text-ink-muted">
              {mounted ? `${stamp} IST` : "\u00a0"}
              {mounted && up && <> · {up.inProgress ? <>on shift until <b className="text-ok">{String(up.shift.endTime ?? "")}</b></> : <>next shift <b className="text-ok">{String(up.shift.startTime ?? "")}</b> in {fmtIn(mins)}</>}</>}
            </p>
            <div className="ml-auto flex items-center gap-2">
              {dev && <span className="text-xs text-warn">local dev sign-in</span>}
              <DayNight />
            </div>
          </header>
          {needsSecondFactor && <p role="alert" className="rounded-lg border border-warn-line bg-warn-bg px-3 py-2 text-[13px]"><b className="text-warn">Security step needed.</b> Add an authenticator app or a passkey on the account page to open the rest of the workspace.</p>}
          <CommandBar />
          <main id="main" className="mt-1 min-w-0">{children}</main>
        </div>
      </div>

      {mobileOpen && (
        <>
          <div className="scrim md:hidden" onClick={() => setMobileOpen(false)} aria-hidden />
          <aside className="chrome fixed inset-y-0 left-0 z-[61] flex w-72 flex-col gap-4 overflow-y-auto border-r px-3 py-4 md:hidden" aria-label="Workspace menu">
            <div className="flex items-center justify-between px-2"><span className="text-sm font-bold"><span className="text-ok">mani</span><span className="text-ink-faint">@</span><span className="text-signal">cloudops-os</span></span>
              <button onClick={() => setMobileOpen(false)} aria-label="Close menu" className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-tint-strong">✕</button></div>
            <SidebarList current={current} badges={badges} onPick={() => setMobileOpen(false)} />
            <form action="/auth/logout" method="post" className="mt-auto"><button className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2 text-[13px] text-ink-muted hover:bg-tint-strong"><Icon name="signout" size={16} />sign out</button></form>
          </aside>
        </>
      )}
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
