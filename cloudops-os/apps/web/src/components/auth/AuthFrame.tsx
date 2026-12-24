/** The terminal-style frame shared by the sign-in, reset and verification pages. */
export function AuthFrame({ path, title, children }: { path: string; title: string; children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-abyss px-4 py-10">
      <div className="w-full max-w-[420px]">
        <p className="mb-3 text-sm font-bold"><span className="text-ok">mani</span><span className="text-ink-faint">@</span><span className="text-signal">cloudops-os</span> <span className="text-ink-muted">~/{path}</span></p>
        <section className="glass-panel rise p-6" aria-labelledby="auth-title">
          <h1 id="auth-title" className="text-xl font-bold">{title}</h1>
          <div className="mt-4">{children}</div>
        </section>
        <p className="mt-4 text-center text-xs text-ink-faint">Private workspace. Signed-in sessions are listed on your account page.</p>
      </div>
    </main>
  );
}

export function Field({ id, label, hint, ...input }: React.InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; hint?: string }) {
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-[13px] font-medium">{label}</label>
      <input id={id} name={id} className="field h-11" {...input} />
      {hint && <p className="text-xs text-ink-faint">{hint}</p>}
    </div>
  );
}
