"use client";

import Link from "next/link";
import { useState } from "react";
import { authClient, authMessage } from "@/lib/auth-client";
import { AuthFrame, Field } from "./AuthFrame";

type Step = "password" | "code";

/**
 * Email + password with "remember me", then a second step for the authenticator code (or a
 * backup code) when two-factor is on. Passkey sign-in skips both. GitHub stays as a fallback
 * button until it's switched off.
 */
export function LoginForm({ next, github, notice, firstTime = false }: { next: string; github: boolean; notice: string | null; firstTime?: boolean }) {
  const [step, setStep] = useState<Step>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [code, setCode] = useState("");
  const [backup, setBackup] = useState(false);
  const [trust, setTrust] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(notice);

  const done = () => { window.location.assign(next); };

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null); setInfo(null);
    const { data, error: err } = await authClient.signIn.email({ email: email.trim(), password, rememberMe: remember });
    setBusy(false);
    if (err) {
      if (err.code === "EMAIL_NOT_VERIFIED") {
        const sent = await authClient.sendVerificationEmail({ email: email.trim(), callbackURL: "/login?verified=1" }).catch(() => ({ error: { message: "" } }));
        setError(sent?.error ? "Confirm your email first. We couldn't send a new link just now; sign in with GitHub and use the email check on the account page." : authMessage(err));
        return;
      }
      setError(authMessage(err));
      return;
    }
    if ((data as { twoFactorRedirect?: boolean } | null)?.twoFactorRedirect) { setStep("code"); setPassword(""); return; }
    done();
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    const c = code.replace(/\s+/g, "");
    const res = backup
      ? await authClient.twoFactor.verifyBackupCode({ code: c, trustDevice: trust })
      : await authClient.twoFactor.verifyTotp({ code: c, trustDevice: trust });
    setBusy(false);
    if (res.error) { setError(authMessage(res.error)); return; }
    done();
  };

  const withPasskey = async () => {
    setBusy(true); setError(null);
    const res = await authClient.signIn.passkey();
    setBusy(false);
    if (res?.error) { setError(res.error.message?.includes("cancel") || res.error.message?.includes("NotAllowed") ? "Passkey sign-in was cancelled." : authMessage(res.error)); return; }
    done();
  };

  if (step === "code") {
    return (
      <AuthFrame path="login/2fa" title="Enter your code">
        <form onSubmit={verify} className="grid gap-4" noValidate>
          <p className="text-[13px] text-ink-muted">{backup ? "Enter one of the backup codes you saved when you turned on two-factor sign-in. Each works once." : "Open your authenticator app and enter the 6-digit code for Mani (older setups show it as CloudOps OS)."}</p>
          <Field id="code" label={backup ? "Backup code" : "6-digit code"} inputMode={backup ? "text" : "numeric"} autoComplete="one-time-code" autoFocus required
            value={code} onChange={(e) => setCode(e.target.value)} aria-invalid={!!error} />
          <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={trust} onChange={(e) => setTrust(e.target.checked)} /> Trust this device for 30 days</label>
          {error && <p role="alert" className="text-[13px] text-danger-ink">{error}</p>}
          <button className="btn btn-primary h-11" disabled={busy || !code.trim()}>{busy ? "Checking…" : "Verify and continue"}</button>
          <button type="button" className="text-left text-[13px] text-signal hover:underline" onClick={() => { setBackup(!backup); setCode(""); setError(null); }}>
            {backup ? "Use the authenticator app instead" : "Lost your phone? Use a backup code"}
          </button>
        </form>
      </AuthFrame>
    );
  }

  if (firstTime) {
    return (
      <AuthFrame path="setup" title="Set up your account">
        <ol className="grid list-decimal gap-2 pl-5 text-[13px]">
          <li>Sign in with GitHub once. This proves you're the owner.</li>
          <li>On the account page that opens, choose <b>Set up email sign-in</b> and pick your email and password.</li>
          <li>Click the link in the confirmation email, then sign in here with your email from then on.</li>
        </ol>
        <p className="mt-3 text-xs text-ink-faint">There's no public sign-up: this workspace has one owner, you.</p>
        {github
          ? <a href={`/auth/login?next=${encodeURIComponent(next)}`} className="btn btn-primary mt-4 h-11 w-full">Continue with GitHub</a>
          : <p role="alert" className="mt-4 text-[13px] text-danger-ink">GitHub sign-in is switched off, so the account can't be set up. Remove GITHUB_LOGIN from Vercel's settings and redeploy.</p>}
      </AuthFrame>
    );
  }

  return (
    <AuthFrame path="login" title="Sign in">
      {info && <p role="status" className="mb-4 rounded-lg border border-line bg-ok-bg px-3 py-2 text-[13px] text-ok-ink">{info}</p>}
      <form onSubmit={signIn} className="grid gap-4" noValidate>
        <Field id="email" label="Email" type="email" autoComplete="username webauthn" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!error} />
        <Field id="password" label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!error} />
        <div className="flex items-center justify-between gap-3 text-[13px]">
          <label className="flex items-center gap-2"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Remember me for 30 days</label>
          <Link href="/reset" className="text-signal hover:underline">Forgot password?</Link>
        </div>
        {error && <p role="alert" className="text-[13px] text-danger-ink">{error}</p>}
        <button className="btn btn-primary h-11" disabled={busy || !email || !password}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
      <div className="my-4 flex items-center gap-3 text-xs text-ink-faint"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>
      <div className="grid gap-2">
        <button type="button" onClick={withPasskey} disabled={busy} className="btn btn-quiet h-11">Use a passkey (Face ID, fingerprint)</button>
        {github && <a href={`/auth/login?next=${encodeURIComponent(next)}`} className="btn btn-quiet h-11">Continue with GitHub</a>}
      </div>
    </AuthFrame>
  );
}
