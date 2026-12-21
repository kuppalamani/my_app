"use client";

import Link from "next/link";
import { useState } from "react";
import { HeroScene } from "@/components/three/HeroScene";

interface Project { slug: string; title: string; tagline: string }

export function Hero({ name, headline, skills, projects, resumeHref }: { name: string; headline: string; skills: string[]; projects: Project[]; resumeHref?: string }) {
  const [selected, setSelected] = useState<string | null>(null);
  const active = projects.find((p) => p.slug === selected);

  return (
    <section aria-labelledby="hero-title" className="relative grid min-h-[100svh] items-center gap-6 pt-24 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="glass-hero relative z-10 py-4 pl-6 sm:pl-8">
        <h1 id="hero-title" className="max-w-[9ch] text-[clamp(3rem,7vw,6rem)] font-semibold leading-[0.95] tracking-[-0.035em]">
          {name}
        </h1>
        <p className="mt-6 max-w-[34ch] text-[clamp(1.2rem,1.7vw,1.55rem)] leading-snug text-ink">{headline}</p>
        <p className="mt-4 max-w-[52ch] text-ink-muted">
          Cloud Operations with a DevOps and SRE focus. Day to day: {skills.slice(0, 5).join(", ")}.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <a href="#projects" className="btn btn-primary">View projects</a>
          {resumeHref && <a href={resumeHref} className="btn btn-quiet" download>Download résumé</a>}
          <a href="#contact" className="btn btn-quiet">Contact me</a>
        </div>
      </div>

      <div className="relative h-[50svh] min-h-[340px] lg:h-[72svh]">
        <HeroScene projects={projects} selected={selected} onSelect={(s) => setSelected((cur) => (cur === s ? null : s))} />

        {/* Accessible equivalent of the 3D crystals */}
        <div className="absolute inset-x-0 bottom-0 z-10 flex flex-wrap justify-center gap-2 p-3" role="group" aria-label="Explore projects">
          {projects.map((p) => (
            <button key={p.slug} type="button" aria-pressed={selected === p.slug} onClick={() => setSelected((c) => (c === p.slug ? null : p.slug))}
              className={`glass-card px-3 py-1.5 text-sm transition-colors ${selected === p.slug ? "border-signal text-signal" : "text-ink-muted hover:text-ink"}`}>
              {p.title}
            </button>
          ))}
        </div>

        {active && (
          <div role="region" aria-live="polite" aria-label={`${active.title} summary`} className="glass-panel absolute right-2 top-4 z-20 w-[min(22rem,calc(100%-1rem))] p-5">
            <h2 className="text-xl font-semibold">{active.title}</h2>
            <p className="mt-2 text-sm text-ink-muted">{active.tagline}</p>
            <div className="mt-4 flex gap-2">
              <Link href={`/projects/${active.slug}`} className="btn btn-primary text-sm">Read case study</Link>
              <button type="button" className="btn btn-quiet text-sm" onClick={() => setSelected(null)}>Close</button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
