"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MODULES } from "./modules";
import { CommandPalette } from "./CommandPalette";
import { Toaster } from "./Toaster";

const GROUPS = ["Today", "Career", "Growth", "Create", "Operate"] as const;

export function Shell({ children, email, dev }: { children: React.ReactNode; email?: string; dev?: boolean }) {
  const [qc] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } } }));
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const path = usePathname();
  const current = MODULES.find((m) => m.href === path) ?? MODULES.find((m) => m.href !== "/app" && path.startsWith(m.href));

  const nav = (
    <nav aria-label="Workspace" className="flex h-full flex-col gap-6 overflow-y-auto p-3">
      {GROUPS.map((g) => (
        <div key={g}>
          {!collapsed && <p className="px-3 pb-1 text-xs text-ink-faint">{g}</p>}
          <ul className="grid gap-0.5">
            {MODULES.filter((m) => m.group === g).map((m) => {
              const active = m === current;
              return (
                <li key={m.href}>
                  <Link href={m.href} aria-current={active ? "page" : undefined} onClick={() => setMobileOpen(false)} title={collapsed ? m.label : undefined}
                    className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm ${active ? "bg-indigo font-semibold text-ink" : "text-ink-muted hover:bg-white/5 hover:text-ink"}`}>
                    <span className={collapsed ? "sr-only" : ""}>{m.label}</span>
                    {collapsed && <span aria-hidden className="font-display font-semibold">{m.label[0]}</span>}
                    {!collapsed && !m.built && <span className="text-[0.7rem] text-ink-faint">P{m.phase}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <QueryClientProvider client={qc}>
      <Toaster>
        <div className="relative z-10 flex min-h-svh">
          <aside className={`glass-nav sticky top-3 m-3 hidden h-[calc(100svh-1.5rem)] shrink-0 flex-col transition-[width] md:flex ${collapsed ? "w-16" : "w-60"}`}>
            <div className="flex items-center justify-between px-4 pt-4">
              {!collapsed && <Link href="/app" className="font-display text-[13px] font-semibold tracking-[0.04em]">MANIKANTA KUPPALA</Link>}
              <button type="button" className="rounded-md p-1.5 text-ink-muted hover:text-ink" onClick={() => setCollapsed((c) => !c)} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed}>
                {collapsed ? "»" : "«"}
              </button>
            </div>
            {nav}
          </aside>

          {mobileOpen && (
            <>
              <div className="scrim md:hidden" onClick={() => setMobileOpen(false)} aria-hidden />
              <aside className="glass-modal fixed inset-y-3 left-3 z-[61] w-72 md:hidden" aria-label="Workspace menu">{nav}</aside>
            </>
          )}

          <div className="min-w-0 flex-1 px-3 pb-16 md:pl-0 md:pr-6">
            <header className="glass-nav sticky top-3 z-[40] mt-3 flex items-center gap-3 px-4 py-2.5">
              <button className="btn btn-quiet min-h-9 px-3 md:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu">Menu</button>
              <nav aria-label="Breadcrumb" className="min-w-0 flex-1 truncate text-sm text-ink-muted">
                <Link href="/app" className="hover:text-ink">Workspace</Link>
                {current && current.href !== "/app" && <> <span aria-hidden>/</span> <span className="text-ink">{current.label}</span></>}
              </nav>
              <button className="btn btn-quiet min-h-9 px-3 text-sm" onClick={() => window.dispatchEvent(new Event("open-command-palette"))}>
                Search <kbd className="ml-1 hidden rounded border border-white/15 px-1.5 text-xs text-ink-faint sm:inline">Ctrl K</kbd>
              </button>
              {dev && <span className="hidden text-xs text-warn lg:inline">Local dev auth</span>}
              <form action="/auth/logout" method="post"><button className="text-sm text-ink-muted hover:text-ink" title={email}>Sign out</button></form>
            </header>
            <main id="main" className="pt-6">{children}</main>
          </div>
        </div>
        <CommandPalette />
      </Toaster>
    </QueryClientProvider>
  );
}
