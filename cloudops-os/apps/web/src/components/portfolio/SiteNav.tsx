import Link from "next/link";

const links = [["#about", "About"], ["#experience", "Experience"], ["#projects", "Projects"], ["#skills", "Skills"], ["#contact", "Contact"]] as const;

export function SiteNav({ name }: { name: string }) {
  return (
    <header className="fixed inset-x-0 top-3 z-[40] px-3">
      <nav aria-label="Primary" className="glass-nav mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2.5">
        <Link href="/" className="font-display text-lg font-semibold tracking-tight">{name}</Link>
        <ul className="hidden gap-1 md:flex">
          {links.map(([href, label]) => (
            <li key={href}><a href={href} className="rounded-lg px-3 py-2 text-sm text-ink-muted hover:text-ink">{label}</a></li>
          ))}
        </ul>
        <a href="#contact" className="btn btn-quiet min-h-9 text-sm md:hidden">Contact</a>
      </nav>
    </header>
  );
}
