"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { dayInTz, isDue } from "@cloudops/core";
import { api } from "@/lib/api";
import { MODULES, type ModuleDef } from "./modules";
import { CommandPalette } from "./CommandPalette";
import { Toaster } from "./Toaster";
import { Icon } from "./icons";
import { ThemeSwitch } from "./ThemeSwitch";

const GROUPS = ["Today", "Career", "Growth", "Create", "Operate"] as const;
const openSearch = () => window.dispatchEvent(new Event("open-command-palette"));

/** Bottom dock: four areas, each owning a set of modules. */
const DOCK: Array<{ label: string; href: string; owns: ModuleDef["group"][] }> = [
  { label: "Overview", href: "/app", owns: ["Today", "Operate"] },
  { label: "Learning", href: "/app/learning", owns: ["Growth"] },
  { label: "Career", href: "/app/work", owns: ["Career"] },
  { label: "Content", href: "/app/social", owns: ["Create"] },
];
const QUICK = [
  { label: "Log learning time", href: "/app/learning", icon: "/app/learning" },
  { label: "Log work", href: "/app/work", icon: "/app/work" },
  { label: "Add a goal", href: "/app/goals?new=1", icon: "/app/goals" },
  { label: "Draft a post", href: "/app/social", icon: "/app/social" },
  { label: "Plan a shift", href: "/app/roster", icon: "/app/roster" },
];

const railBtn = (active?: boolean) =>
  `peer relative flex h-11 w-11 items-center justify-center rounded-full transition-colors ${active ? "bg-[#a855f7] text-white" : "text-[#d8cbe4] hover:bg-white/15 hover:text-white"}`;

/** A round icon in the glass rail, with its name on hover or keyboard focus, and an optional badge. */
function RailItem({ m, active, badge }: { m: ModuleDef; active: boolean; badge?: number }) {
  return (
    <li className="relative">
      <Link href={m.href} aria-label={badge ? `${m.label}, ${badge} waiting` : m.label} aria-current={active ? "page" : undefined} className={railBtn(active)}>
        <Icon name={m.href} size={19} />
        {!!badge && <span aria-hidden className="absolute right-0.5 top-0.5 min-w-4 rounded-full bg-[#db2777] px-1 text-center text-[10px] font-semibold leading-4 text-white">{badge > 99 ? "99+" : badge}</span>}
      </Link>
      <span role="tooltip" className="pointer-events-none absolute left-full top-1/2 z-[70] ml-3 -translate-y-1/2 whitespace-nowrap rounded-lg bg-[#1e1228] px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-lg transition-opacity peer-hover:opacity-100 peer-focus-visible:opacity-100">{m.label}</span>
    </li>
  );
}

function QuickAdd() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  return (
    <div ref={ref} className="relative ml-1">
      <button type="button" aria-label="Quick add" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen((o) => !o)}
        className={`flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-[#a855f7] to-[#ec4899] text-white shadow-[0_8px_20px_rgb(168_85_247/0.5)] transition-transform ${open ? "rotate-45" : ""}`}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
      </button>
      {open && (
        <ul role="menu" className="glass-modal absolute bottom-14 right-0 grid w-56 gap-0.5 p-2">
          {QUICK.map((q) => (
            <li key={q.label} role="none"><Link role="menuitem" href={q.href} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm hover:bg-tint"><Icon name={q.icon} size={17} />{q.label}</Link></li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Frame({ children, email, dev }: { children: React.ReactNode; email?: string; dev?: boolean }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const path = usePathname();
  const current = MODULES.find((m) => m.href === path) ?? MODULES.find((m) => m.href !== "/app" && path.startsWith(m.href));
  const dock = DOCK.find((d) => current && d.owns.includes(current.group)) ?? DOCK[0]!;

  // Badges, sharing the cache with the screens that show the same data.
  const today = dayInTz(new Date(), "Asia/Kolkata");
  const questions = useQuery({ queryKey: ["interview-questions"], queryFn: () => api.listAll("interview-questions") });
  const posts = useQuery({ queryKey: ["social-posts"], queryFn: () => api.listAll("social-posts") });
  const finops = useQuery({ queryKey: ["finops"], queryFn: api.finops.summary });
  const badges: Record<string, number> = {
    "/app/interviews": (questions.data ?? []).filter((q) => isDue(q as never, today)).length,
    "/app/social": (posts.data ?? []).filter((p) => p.status === "review").length,
    "/app/finops": finops.data?.summary?.spikes.length ?? 0,
  };
  const hour = Number(new Date().toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }));
  const greeting = hour < 5 ? "Working late" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <>
      <div className="relative z-10 flex min-h-svh items-start justify-center gap-4 p-3 pb-28 md:p-6 md:pb-28">
        <aside className="chrome sticky top-6 hidden shrink-0 rounded-[30px] px-2 py-3 md:block" aria-label="Workspace">
          <nav aria-label="Modules">
            {GROUPS.map((g, gi) => (
              <ul key={g} aria-label={g} className={`grid gap-1 ${gi ? "mt-1.5 border-t border-white/10 pt-1.5" : ""}`}>
                {MODULES.filter((m) => m.group === g).map((m) => <RailItem key={m.href} m={m} active={m === current} badge={badges[m.href]} />)}
              </ul>
            ))}
          </nav>
          <ul className="mt-1.5 grid gap-1 border-t border-white/10 pt-1.5">
            <li><form action="/auth/logout" method="post"><button aria-label="Sign out" title={email ? `Sign out ${email}` : "Sign out"} className={railBtn()}><Icon name="signout" size={19} /></button></form></li>
          </ul>
        </aside>

        <div className="glass-window min-w-0 w-full max-w-[1240px] p-3 sm:p-5">
          <header className="mb-4 flex flex-wrap items-center gap-3">
            <button className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-tint md:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Icon name="menu" /></button>
            <Link href="/app" className="flex min-w-0 items-center gap-3">
              <span aria-hidden className="flex h-10 w-12 items-center justify-center rounded-[12px] bg-gradient-to-br from-[#1d1326] to-[#3b1a5e] font-display text-[13px] font-bold text-white">MK</span>
              <span className="hidden min-w-0 sm:block"><span className="block font-display text-[15px] font-semibold leading-tight">CloudOps OS</span><span className="block truncate text-xs text-ink-muted">{current?.label ?? "Workspace"}</span></span>
            </Link>
            <button type="button" onClick={openSearch} className="order-last flex h-11 min-w-0 flex-[1_1_100%] items-center gap-2.5 rounded-full border border-line-strong bg-tint px-3.5 text-left text-sm text-ink-muted hover:border-line-hover sm:order-none sm:mx-auto sm:max-w-[440px] sm:flex-[1_1_240px]">
              <span aria-hidden className="h-[22px] w-[22px] shrink-0 rounded-full bg-[conic-gradient(from_200deg,#a855f7,#ec4899,#f9a8d4,#22d3ee,#a855f7)]" />
              <span className="min-w-0 flex-1 truncate">Search your workspace…</span>
              <span className="hidden shrink-0 rounded-full bg-tint-strong px-2 py-0.5 text-[11px] lg:inline">AI help coming soon</span>
              <kbd className="hidden shrink-0 rounded border border-line-strong px-1.5 text-[11px] sm:inline">Ctrl K</kbd>
            </button>
            <div className="ml-auto flex items-center gap-2 sm:ml-0">
              <ThemeSwitch className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-tint hover:border-line-hover" />
              <span className="flex items-center gap-2 text-sm">
                <span aria-hidden className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#a855f7] to-[#ec4899] font-display text-[13px] font-bold text-white">M</span>
                <span className="hidden lg:inline">{greeting}, <b>Manikanta</b></span>
              </span>
            </div>
          </header>
          {dev && <p className="-mt-2 mb-2 text-right text-xs text-warn">Local dev sign-in</p>}
          <main id="main">{children}</main>
        </div>
      </div>

      <nav aria-label="Areas" className="chrome fixed bottom-4 left-1/2 z-[45] flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-0.5 rounded-full p-1.5">
        {DOCK.map((d) => {
          const on = d === dock;
          return <Link key={d.label} href={d.href} aria-current={on ? "page" : undefined}
            className={`flex h-10 items-center rounded-full px-3 text-[13px] font-medium transition-colors sm:px-4 sm:text-sm ${on ? "bg-white text-[#1d1326]" : "text-[#efe6f6] hover:bg-white/10"}`}>{d.label}</Link>;
        })}
        <QuickAdd />
      </nav>

      {mobileOpen && (
        <>
          <div className="scrim md:hidden" onClick={() => setMobileOpen(false)} aria-hidden />
          <aside className="chrome fixed inset-y-3 left-3 z-[61] w-72 overflow-y-auto rounded-[26px] p-3 md:hidden" aria-label="Workspace menu">
            <nav aria-label="Workspace" className="grid gap-4">
              {GROUPS.map((g) => (
                <div key={g}>
                  <p className="px-3 pb-1 text-xs text-[#d8cbe4]">{g}</p>
                  <ul className="grid gap-0.5">
                    {MODULES.filter((m) => m.group === g).map((m) => (
                      <li key={m.href}>
                        <Link href={m.href} onClick={() => setMobileOpen(false)} aria-current={m === current ? "page" : undefined}
                          className={`flex items-center gap-3 rounded-full px-3 py-2.5 text-sm ${m === current ? "bg-[#a855f7] font-semibold text-white" : "text-[#efe6f6] hover:bg-white/10"}`}>
                          <Icon name={m.href} size={18} /><span className="flex-1">{m.label}</span>
                          {!!badges[m.href] && <span className="rounded-full bg-[#db2777] px-1.5 text-[11px] font-semibold text-white">{badges[m.href]}</span>}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <form action="/auth/logout" method="post"><button className="flex w-full items-center gap-3 rounded-full px-3 py-2.5 text-sm text-[#efe6f6] hover:bg-white/10"><Icon name="signout" size={18} />Sign out</button></form>
            </nav>
          </aside>
        </>
      )}
    </>
  );
}

export function Shell(props: { children: React.ReactNode; email?: string; dev?: boolean }) {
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
