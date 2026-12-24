"use client";

import Link from "next/link";
import { useState } from "react";
import { authClient, authMessage } from "@/lib/auth-client";
import { AuthFrame, Field } from "./AuthFrame";

export function ResetForm({ token, expired }: { token: string | null; expired: boolean }) {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(expired ? "That link has expired. Ask for a new one." : null);
  const [sent, setSent] = useState(false);

  const request = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    const { error: err } = await authClient.requestPasswordReset({ email: email.trim(), redirectTo: "/reset" });
    setBusy(false);
    // Same answer whether or not the email has an account, so the form can't be used to look up accounts.
    if (err && err.status === 429) { setError(authMessage(err)); return; }
    setSent(true);
  };

  const setNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.length < 12) { setError("Use at least 12 characters."); return; }
    if (pw !== pw2) { setError("The two passwords don't match."); return; }
    setBusy(true); setError(null);
    const { error: err } = await authClient.resetPassword({ newPassword: pw, token: token! });
    setBusy(false);
    if (err) { setError(authMessage(err)); return; }
    window.location.assign("/login?reset=1");
  };

  if (token && !expired) {
    return (
      <AuthFrame path="reset" title="Choose a new password">
        <form onSubmit={setNew} className="grid gap-4" noValidate>
          <Field id="new-password" label="New password" type="password" autoComplete="new-password" hint="At least 12 characters. A short sentence is easy to remember." required value={pw} onChange={(e) => setPw(e.target.value)} />
          <Field id="confirm-password" label="Type it again" type="password" autoComplete="new-password" required value={pw2} onChange={(e) => setPw2(e.target.value)} />
          {error && <p role="alert" className="text-[13px] text-danger-ink">{error}</p>}
          <button className="btn btn-primary h-11" disabled={busy}>{busy ? "Saving…" : "Save and sign in again"}</button>
          <p className="text-xs text-ink-faint">Every other signed-in device is signed out when you change the password.</p>
        </form>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame path="reset" title="Reset your password">
      {sent ? (
        <div className="grid gap-4">
          <p role="status" className="text-[13px]">If <b>{email}</b> has an account, a reset link is on its way. It works for 30 minutes.</p>
          <Link href="/login" className="btn btn-quiet h-11">Back to sign in</Link>
        </div>
      ) : (
        <form onSubmit={request} className="grid gap-4" noValidate>
          <p className="text-[13px] text-ink-muted">Enter your email and we'll send a link to choose a new password.</p>
          <Field id="email" label="Email" type="email" autoComplete="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
          {error && <p role="alert" className="text-[13px] text-danger-ink">{error}</p>}
          <button className="btn btn-primary h-11" disabled={busy || !email}>{busy ? "Sending…" : "Send reset link"}</button>
          <Link href="/login" className="text-[13px] text-signal hover:underline">Back to sign in</Link>
        </form>
      )}
    </AuthFrame>
  );
}
