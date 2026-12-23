"use client";

import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

const schema = z.object({
  name: z.string().trim().min(2, "Enter your name."),
  email: z.string().trim().email("Enter a valid email address."),
  message: z.string().trim().min(20, "Write at least 20 characters so I can reply usefully.").max(4000),
  website: z.string().max(0).optional(),
});
type Values = z.infer<typeof schema>;

declare global { interface Window { turnstile?: { render: (el: HTMLElement, o: Record<string, unknown>) => string; reset: (id?: string) => void } } }

export function ContactForm({ apiOrigin, siteKey }: { apiOrigin: string; siteKey?: string }) {
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<Values>({ resolver: zodResolver(schema) });
  const [status, setStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [token, setToken] = useState<string>(siteKey ? "" : "local-dev-no-bot-check");
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!siteKey || !box.current) return;
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = () => window.turnstile?.render(box.current!, { sitekey: siteKey, theme: "dark", callback: setToken });
    document.head.appendChild(s);
    return () => { s.remove(); };
  }, [siteKey]);

  const onSubmit = async (v: Values) => {
    setStatus(null);
    try {
      const res = await fetch(apiOrigin ? `${apiOrigin}/public/contact` : "/api/public/contact", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...v, turnstileToken: token }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error?.message ?? "The message was not sent. Try again in a minute.");
      reset();
      setStatus({ kind: "ok", text: "Message sent. I usually reply within two working days." });
    } catch (e) {
      setStatus({ kind: "error", text: (e as Error).message });
      window.turnstile?.reset();
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      {(["name", "email"] as const).map((f) => (
        <div key={f}>
          <label htmlFor={f} className="mb-1 block text-sm text-ink-muted">{f === "name" ? "Your name" : "Email"}</label>
          <input id={f} type={f === "email" ? "email" : "text"} autoComplete={f} className="field" aria-invalid={!!errors[f]} aria-describedby={`${f}-err`} {...register(f)} />
          <p id={`${f}-err`} className="mt-1 text-sm text-danger-ink">{errors[f]?.message}</p>
        </div>
      ))}
      <div>
        <label htmlFor="message" className="mb-1 block text-sm text-ink-muted">Message</label>
        <textarea id="message" rows={5} className="field" aria-invalid={!!errors.message} aria-describedby="message-err" {...register("message")} />
        <p id="message-err" className="mt-1 text-sm text-danger-ink">{errors.message?.message}</p>
      </div>
      <div className="hidden" aria-hidden><label>Website<input tabIndex={-1} autoComplete="off" {...register("website")} /></label></div>
      <div ref={box} />
      <div className="flex items-center gap-4">
        <button type="submit" className="btn btn-primary" disabled={isSubmitting || !token}>{isSubmitting ? "Sending…" : "Send message"}</button>
        {status && <p role="status" className={status.kind === "ok" ? "text-ok" : "text-danger-ink"}>{status.text}</p>}
      </div>
    </form>
  );
}
