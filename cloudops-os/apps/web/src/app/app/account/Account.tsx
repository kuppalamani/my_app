"use client";

import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import { authClient, authMessage } from "@/lib/auth-client";
import { useToast } from "@/components/app/Toaster";

type Activity = { at: string; action: string; ip: string | null; user_agent: string | null };
type Info = { items: Activity[]; ownerConfigured: boolean; via?: string; githubLogin: boolean; email?: { configured: boolean; from: string; testSender: boolean } };
type Sess = { id: string; token: string; createdAt: string | Date; updatedAt: string | Date; ipAddress?: string | null; userAgent?: string | null };
type Passkey = { id: string; name?: string | null; createdAt: string | Date; deviceType?: string };

const card = "glass-panel rise grid content-start gap-3 p-4";
const H2 = ({ id, n, dot, children }: { id: string; n: number; dot: string; children: React.ReactNode }) => (
  <h2 id={id} className="text-[13px] font-medium text-ink-muted"><span aria-hidden style={{ color: dot }}>●</span> [{n}] {children}</h2>
);
const when = (d: string | Date) => new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" });
const device = (ua?: string | null) => {
  if (!ua) return "Unknown device";
  const os = /iPhone|iPad/.test(ua) ? "iPhone/iPad" : /Android/.test(ua) ? "Android" : /Mac OS X/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "Device";
  const br = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  return `${br} on ${os}`;
};
const ACTION: Record<string, string> = {
  sign_in: "Signed in with email or passkey", sign_in_github: "Signed in with GitHub", sign_out: "Signed out",
  owner_email_setup: "Set up email sign-in",
};

export function Account({ setup }: { setup: boolean }) {
  const toast = useToast();
  const session = authClient.useSession();
  const [info, setInfo] = useState<Info | null>(null);
  const load = useCallback(async () => {
    const r = await fetch("/api/account/activity", { cache: "no-store" });
    if (r.ok) setInfo(await r.json());
  }, []);
  useEffect(() => { void load(); }, [load]);

  const user = session.data?.user as (NonNullable<typeof session.data>["user"] & { twoFactorEnabled?: boolean; designation?: string; bio?: string; phone?: string; socialLinks?: string }) | undefined;
  const emailSession = !!user;

  return (
    <div className="grid gap-3">
      <div>
        <h1 className="text-2xl font-bold">Account</h1>
        <p className="text-[13px] text-ink-muted">Sign-in, security, signed-in devices and your profile.</p>
      </div>
      {setup && emailSession && !user?.twoFactorEnabled && (
        <p role="alert" className="rounded-lg border border-warn-line bg-warn-bg px-3 py-2 text-[13px]">
          <b className="text-warn">One more step.</b> Add an authenticator app or a passkey below. The rest of the workspace opens as soon as one is set up.
        </p>
      )}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {!emailSession && <EmailSetup info={info} onDone={() => { void load(); toast({ kind: "ok", text: "Check your inbox. Open the confirmation link, then sign in with your email." }); }} />}
        {emailSession && <Profile user={user!} onSaved={() => { void session.refetch(); toast({ kind: "ok", text: "Profile saved." }); }} />}
        {emailSession && <Security twoFactor={!!user?.twoFactorEnabled} onChange={() => { void session.refetch(); void load(); }} />}
        {emailSession && <Passkeys onChange={() => void load()} />}
        {emailSession && <Devices current={session.data?.session.token} />}
        <EmailCheck info={info} defaultTo={user?.email ?? ""} />
        <ThisDevice />
        <ActivityPane info={info} />
      </div>
    </div>
  );
}

function EmailSetup({ info, onDone }: { info: Info | null; onDone: () => void }) {
  const [name, setName] = useState("Manikanta Kuppala");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  if (!info) return <section className={card}><div className="skeleton h-40 w-full" /></section>;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.length < 12) { setError("Use at least 12 characters."); return; }
    if (pw !== pw2) { setError("The two passwords don't match."); return; }
    setBusy(true); setError(null);
    const r = await fetch("/api/account/owner-setup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, email, password: pw }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setError(j?.error?.message ?? "Couldn't set up email sign-in."); return; }
    setSent(j.email); setPw(""); setPw2(""); onDone();
  };
  return (
    <section className={`${card} lg:col-span-2`} aria-labelledby="a1">
      <H2 id="a1" n={1} dot="var(--color-m-green)">email sign-in</H2>
      {info.ownerConfigured ? (
        <div className="grid gap-2 text-[13px]">
          <p>Email sign-in is set up. You're signed in with <b>{info.via === "github" ? "GitHub" : "the local dev bypass"}</b> right now.</p>
          <p className="text-ink-muted">Sign out and sign in with your email to manage your password, two-factor, passkeys and devices.</p>
          <form action="/auth/logout" method="post"><button className="btn btn-quiet h-10">Sign out and use email</button></form>
        </div>
      ) : sent ? (
        <p role="status" className="text-[13px]">We sent a confirmation link to <b>{sent}</b>. Open it, then sign in at <a className="text-signal underline" href="/login">/login</a> with that email and your new password.</p>
      ) : (
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2" noValidate>
          <p className="text-[13px] text-ink-muted sm:col-span-2">Set up your own email and password. Your data stays exactly where it is; GitHub keeps working as a backup until you switch it off.</p>
          <label className="grid gap-1 text-[13px]">Full name<input className="field h-10" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required /></label>
          <label className="grid gap-1 text-[13px]">Email<input className="field h-10" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></label>
          <label className="grid gap-1 text-[13px]">Password<input className="field h-10" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" required /><span className="text-xs text-ink-faint">At least 12 characters</span></label>
          <label className="grid gap-1 text-[13px]">Type it again<input className="field h-10" type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" required /></label>
          {error && <p role="alert" className="text-[13px] text-danger-ink sm:col-span-2">{error}</p>}
          <button className="btn btn-primary h-10 sm:col-span-2 sm:justify-self-start" disabled={busy || !email || !pw}>{busy ? "Setting up…" : "Set up email sign-in"}</button>
        </form>
      )}
    </section>
  );
}

function Profile({ user, onSaved }: { user: { name: string; email: string; designation?: string; bio?: string; phone?: string; socialLinks?: string }; onSaved: () => void }) {
  const [f, setF] = useState({ name: user.name ?? "", designation: user.designation ?? "", bio: user.bio ?? "", phone: user.phone ?? "", socialLinks: user.socialLinks ?? "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (f.phone && !/^\+?[0-9 ()-]{7,20}$/.test(f.phone)) { setError("Enter the phone number with digits only, like +91 98765 43210."); return; }
    setBusy(true); setError(null);
    const { error: err } = await authClient.updateUser({ name: f.name.trim(), designation: f.designation.trim(), bio: f.bio.trim().slice(0, 600), phone: f.phone.trim(), socialLinks: f.socialLinks.trim().slice(0, 1000) } as never);
    setBusy(false);
    if (err) { setError(authMessage(err)); return; }
    onSaved();
  };
  return (
    <section className={card} aria-labelledby="a2">
      <H2 id="a2" n={2} dot="var(--color-m-blue)">profile</H2>
      <form onSubmit={save} className="grid gap-3" noValidate>
        <p className="text-[13px]"><span className="text-ink-muted">Email</span> {user.email}</p>
        <label className="grid gap-1 text-[13px]">Full name<input className="field h-10" value={f.name} onChange={set("name")} autoComplete="name" /></label>
        <label className="grid gap-1 text-[13px]">Designation<input className="field h-10" value={f.designation} onChange={set("designation")} placeholder="Cloud Operations Engineer" /></label>
        <label className="grid gap-1 text-[13px]">Mobile (for WhatsApp alerts)<input className="field h-10" value={f.phone} onChange={set("phone")} inputMode="tel" autoComplete="tel" placeholder="+91 …" /></label>
        <label className="grid gap-1 text-[13px]">Short bio<textarea className="field min-h-20 py-2" value={f.bio} onChange={set("bio")} maxLength={600} /></label>
        <label className="grid gap-1 text-[13px]">Social links, one per line<textarea className="field min-h-16 py-2" value={f.socialLinks} onChange={set("socialLinks")} placeholder={"https://linkedin.com/in/…\nhttps://instagram.com/…"} /></label>
        {error && <p role="alert" className="text-[13px] text-danger-ink">{error}</p>}
        <button className="btn btn-primary h-10 justify-self-start" disabled={busy}>{busy ? "Saving…" : "Save profile"}</button>
      </form>
    </section>
  );
}

function Security({ twoFactor, onChange }: { twoFactor: boolean; onChange: () => void }) {
  const toast = useToast();
  const [cur, setCur] = useState("");
  const [nw, setNw] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tfPw, setTfPw] = useState("");
  const [qr, setQr] = useState<{ img: string; secret: string; codes: string[] } | null>(null);
  const [code, setCode] = useState("");

  const changePw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nw.length < 12) { setError("Use at least 12 characters for the new password."); return; }
    setBusy("pw"); setError(null);
    const { error: err } = await authClient.changePassword({ currentPassword: cur, newPassword: nw, revokeOtherSessions: true });
    setBusy(null);
    if (err) { setError(authMessage(err)); return; }
    setCur(""); setNw("");
    toast({ kind: "ok", text: "Password changed. Every other device has been signed out." });
  };
  const startTf = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("tf"); setError(null);
    const { data, error: err } = await authClient.twoFactor.enable({ password: tfPw });
    setBusy(null);
    if (err || !data) { setError(authMessage(err)); return; }
    const uri = (data as { totpURI: string }).totpURI;
    const secret = new URL(uri).searchParams.get("secret") ?? "";
    setQr({ img: await QRCode.toDataURL(uri, { margin: 1, width: 200 }), secret, codes: (data as { backupCodes: string[] }).backupCodes });
    setTfPw("");
  };
  const confirmTf = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("code"); setError(null);
    const { error: err } = await authClient.twoFactor.verifyTotp({ code: code.replace(/\s+/g, "") });
    setBusy(null);
    if (err) { setError(authMessage(err)); return; }
    setQr(null); setCode("");
    toast({ kind: "ok", text: "Two-factor sign-in is on." });
    onChange();
  };
  const disableTf = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("off"); setError(null);
    const { error: err } = await authClient.twoFactor.disable({ password: tfPw });
    setBusy(null);
    if (err) { setError(authMessage(err)); return; }
    setTfPw("");
    toast({ kind: "ok", text: "Two-factor sign-in is off." });
    onChange();
  };

  return (
    <section className={card} aria-labelledby="a3">
      <H2 id="a3" n={3} dot="var(--color-m-red)">security</H2>
      {error && <p role="alert" className="text-[13px] text-danger-ink">{error}</p>}
      <div className="grid gap-2">
        <p className="text-[13px] font-bold">Two-factor sign-in <span className={twoFactor ? "text-ok" : "text-warn"}>{twoFactor ? "on" : "off"}</span></p>
        {qr ? (
          <form onSubmit={confirmTf} className="grid gap-3">
            <p className="text-[13px] text-ink-muted">Scan this with Google Authenticator, Microsoft Authenticator or 1Password, then enter the 6-digit code it shows.</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr.img} alt="QR code for your authenticator app" width={200} height={200} className="rounded-md bg-white p-1" />
            <p className="break-all text-xs text-ink-faint">Can't scan? Enter this key: <span className="text-ink">{qr.secret}</span></p>
            <details className="text-[13px]"><summary className="cursor-pointer text-signal">Backup codes: save these somewhere safe</summary>
              <ul className="mt-2 grid grid-cols-2 gap-1 text-xs">{qr.codes.map((c) => <li key={c} className="rounded bg-tint-strong px-2 py-1">{c}</li>)}</ul>
              <p className="mt-1 text-xs text-ink-faint">Each code works once if you lose your phone. They won't be shown again.</p>
            </details>
            <label className="grid gap-1 text-[13px]">6-digit code<input className="field h-10" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} /></label>
            <button className="btn btn-primary h-10 justify-self-start" disabled={busy === "code" || !code}>{busy === "code" ? "Checking…" : "Turn on two-factor"}</button>
          </form>
        ) : (
          <form onSubmit={twoFactor ? disableTf : startTf} className="flex flex-wrap items-end gap-2">
            <label className="grid flex-1 gap-1 text-[13px]">Current password<input className="field h-10" type="password" autoComplete="current-password" value={tfPw} onChange={(e) => setTfPw(e.target.value)} /></label>
            <button className={`btn h-10 ${twoFactor ? "btn-quiet" : "btn-primary"}`} disabled={!!busy || !tfPw}>{twoFactor ? "Turn off" : "Set up authenticator app"}</button>
          </form>
        )}
      </div>
      <form onSubmit={changePw} className="grid gap-2 border-t border-line pt-3">
        <p className="text-[13px] font-bold">Change password</p>
        <label className="grid gap-1 text-[13px]">Current password<input className="field h-10" type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} /></label>
        <label className="grid gap-1 text-[13px]">New password<input className="field h-10" type="password" autoComplete="new-password" value={nw} onChange={(e) => setNw(e.target.value)} /></label>
        <button className="btn btn-quiet h-10 justify-self-start" disabled={busy === "pw" || !cur || !nw}>{busy === "pw" ? "Saving…" : "Change password"}</button>
        <p className="text-xs text-ink-faint">Changing it signs out every other device.</p>
      </form>
    </section>
  );
}

function Passkeys({ onChange }: { onChange: () => void }) {
  const [list, setList] = useState<Passkey[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const { data } = await authClient.passkey.listUserPasskeys();
    setList((data as Passkey[] | null) ?? []);
  }, []);
  useEffect(() => { void load(); }, [load]);
  const add = async () => {
    setBusy(true); setError(null);
    const res = await authClient.passkey.addPasskey({ name: device(navigator.userAgent) });
    setBusy(false);
    if (res?.error) { setError(res.error.message?.includes("NotAllowed") ? "Adding the passkey was cancelled." : authMessage(res.error)); return; }
    await load(); onChange();
  };
  const remove = async (id: string) => {
    const { error: err } = await authClient.passkey.deletePasskey({ id });
    if (err) { setError(authMessage(err)); return; }
    await load(); onChange();
  };
  return (
    <section className={card} aria-labelledby="a4">
      <H2 id="a4" n={4} dot="var(--color-m-purple)">passkeys · Face ID, fingerprint</H2>
      <p className="text-[13px] text-ink-muted">A passkey signs you in with your phone's or laptop's lock, with no password or code. Add one on each device you use.</p>
      {error && <p role="alert" className="text-[13px] text-danger-ink">{error}</p>}
      {list === null ? <div className="skeleton h-16 w-full" /> : (
        <ul className="grid text-[13px]">
          {list.map((p) => (
            <li key={p.id} className="flex items-center gap-2 border-t border-line py-2">
              <span className="min-w-0 flex-1 truncate">{p.name || "Passkey"} <span className="text-ink-faint">· added {when(p.createdAt)}</span></span>
              <button className="rounded-md px-2 py-1 text-xs text-danger-ink hover:bg-danger-bg" onClick={() => remove(p.id)}>Remove</button>
            </li>
          ))}
          {!list.length && <li className="border-t border-line py-2 text-ink-muted">No passkeys yet.</li>}
        </ul>
      )}
      <button className="btn btn-primary h-10 justify-self-start" onClick={add} disabled={busy}>{busy ? "Waiting for your device…" : "Add a passkey on this device"}</button>
    </section>
  );
}

function Devices({ current }: { current?: string }) {
  const toast = useToast();
  const [list, setList] = useState<Sess[] | null>(null);
  const load = useCallback(async () => {
    const { data } = await authClient.listSessions();
    setList(((data as Sess[] | null) ?? []).sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt)));
  }, []);
  useEffect(() => { void load(); }, [load]);
  const revoke = async (token: string) => { await authClient.revokeSession({ token }); await load(); toast({ kind: "ok", text: "Device signed out." }); };
  const others = async () => { await authClient.revokeOtherSessions(); await load(); toast({ kind: "ok", text: "Signed out everywhere else." }); };
  return (
    <section className={card} aria-labelledby="a5">
      <H2 id="a5" n={5} dot="var(--color-m-orange)">signed-in devices</H2>
      {list === null ? <div className="skeleton h-20 w-full" /> : (
        <ul className="grid text-[13px]">
          {list.map((s) => (
            <li key={s.id} className="flex items-center gap-2 border-t border-line py-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate">{device(s.userAgent)} {s.token === current && <b className="text-ok">· this device</b>}</span>
                <span className="block text-xs text-ink-faint">last active {when(s.updatedAt)}{s.ipAddress ? ` · ${s.ipAddress}` : ""}</span>
              </span>
              {s.token !== current && <button className="rounded-md px-2 py-1 text-xs text-danger-ink hover:bg-danger-bg" onClick={() => revoke(s.token)}>Sign out</button>}
            </li>
          ))}
        </ul>
      )}
      <button className="btn btn-quiet h-10 justify-self-start" onClick={others} disabled={!list || list.length < 2}>Sign out all other devices</button>
    </section>
  );
}

function ActivityPane({ info }: { info: Info | null }) {
  return (
    <section className={card} aria-labelledby="a6">
      <H2 id="a6" n={6} dot="var(--color-m-amber)">recent activity</H2>
      {!info ? <div className="skeleton h-24 w-full" /> : info.items.length ? (
        <ul className="grid text-[13px]">
          {info.items.slice(0, 12).map((a, i) => (
            <li key={i} className="grid grid-cols-[112px_minmax(0,1fr)] gap-2 border-t border-line py-1.5">
              <span className="whitespace-nowrap text-signal">{when(a.at)}</span>
              <span className="min-w-0 truncate">{ACTION[a.action] ?? a.action.replace(/_/g, " ")} <span className="text-ink-faint">· {device(a.user_agent)}</span></span>
            </li>
          ))}
        </ul>
      ) : <p className="text-[13px] text-ink-muted">No sign-ins recorded yet.</p>}
      {info && <p className="text-xs text-ink-faint">GitHub sign-in is <b className={info.githubLogin ? "text-warn" : "text-ok"}>{info.githubLogin ? "on" : "off"}</b>. {info.githubLogin ? "Once email sign-in has worked for a week, set GITHUB_LOGIN=off in Vercel to remove it." : ""}</p>}
    </section>
  );
}

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
const b64ToBytes = (b64: string) => {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

/** Install the app on this phone or laptop, and turn on notifications here. */
function ThisDevice() {
  const toast = useToast();
  const [installEvt, setInstallEvt] = useState<BIP | null>(null);
  const [standalone, setStandalone] = useState(false);
  const [ios, setIos] = useState(false);
  const [push, setPush] = useState<{ configured: boolean; publicKey: string; devices: number } | null>(null);
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setStandalone(window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
    setIos(/iPhone|iPad|iPod/.test(navigator.userAgent));
    const onPrompt = (e: Event) => { e.preventDefault(); setInstallEvt(e as BIP); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    void fetch("/api/push", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then(setPush);
    if ("serviceWorker" in navigator) void navigator.serviceWorker.getRegistration().then((reg) => reg?.pushManager.getSubscription()).then((sub) => setSubscribed(!!sub));
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  const install = async () => { if (!installEvt) return; await installEvt.prompt(); setInstallEvt(null); };
  const turnOn = async () => {
    if (!push?.configured) return;
    setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { toast({ kind: "error", text: "Notifications are blocked for this site. Allow them in the browser settings." }); return; }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(push.publicKey) });
      const r = await fetch("/api/push", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
      if (!r.ok) throw new Error();
      setSubscribed(true);
      toast({ kind: "ok", text: "Notifications are on for this device." });
    } catch {
      toast({ kind: "error", text: "Couldn't turn on notifications here." });
    } finally { setBusy(false); }
  };
  const turnOff = async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) { await fetch("/api/push", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }); await sub.unsubscribe(); }
    setSubscribed(false);
  };
  const [report, setReport] = useState<{ ok: boolean; lines: string[] } | null>(null);
  const test = async () => {
    setReport(null);
    const r = await fetch("/api/push/test", { method: "POST" });
    const j = await r.json().catch(() => ({})) as { sent?: number; error?: string; devices?: Array<{ device: string; service: string; ok: boolean; status?: number; reason?: string }>; message?: string };
    if (!r.ok) { setReport({ ok: false, lines: [`The server couldn't send (${r.status}). ${j?.message ?? ""}`] }); return; }
    if (j.error) { setReport({ ok: false, lines: [j.error] }); return; }
    if (!j.devices?.length) { setReport({ ok: false, lines: ["No device has notifications turned on. Tap Turn on notifications on the phone first."] }); return; }
    setReport({
      ok: !!j.sent,
      lines: j.devices.map((d) => d.ok ? `✓ ${d.device} via ${d.service}: accepted. It should appear within a minute.` : `✗ ${d.device} via ${d.service}: ${d.reason}${d.status ? ` (${d.status})` : ""}`),
    });
  };

  return (
    <section className={card} aria-labelledby="a7">
      <H2 id="a7" n={7} dot="var(--color-m-green)">this device · app and notifications</H2>
      {standalone ? <p className="text-[13px]">CloudOps OS is installed on this device. <b className="text-ok">✓</b></p> : installEvt ? (
        <button className="btn btn-primary h-10 justify-self-start" onClick={install}>Install CloudOps OS on this device</button>
      ) : (
        <div className="grid gap-1 text-[13px]">
          <p className="font-bold">Install the app</p>
          {ios
            ? <p className="text-ink-muted">In Safari, tap the Share button, then <b className="text-ink">Add to Home Screen</b>. Open CloudOps OS from the new icon.</p>
            : <p className="text-ink-muted">Android: in Chrome, open the ⋮ menu and tap <b className="text-ink">Install app</b>. Laptop: use the install icon at the right of Chrome&apos;s address bar.</p>}
        </div>
      )}
      <div className="grid gap-2 border-t border-line pt-3 text-[13px]">
        <p className="font-bold">Notifications <span className={subscribed ? "text-ok" : "text-ink-faint"}>{subscribed ? "on here" : "off here"}</span></p>
        {!push ? <div className="skeleton h-8 w-40" /> : !push.configured ? (
          <p className="text-ink-muted">Not set up yet: add the VAPID keys in Vercel (see the setup steps) and redeploy.</p>
        ) : ios && !standalone ? (
          <p className="text-ink-muted">On iPhone, install the app first (above), then turn notifications on from inside it.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {subscribed ? <button className="btn btn-quiet h-10" onClick={turnOff}>Turn off here</button> : <button className="btn btn-primary h-10" onClick={turnOn} disabled={busy}>{busy ? "Asking…" : "Turn on notifications"}</button>}
            <button className="btn btn-quiet h-10" onClick={test} disabled={!subscribed}>Send a test</button>
          </div>
        )}
        {report && <ul role={report.ok ? "status" : "alert"} className="grid gap-1 text-xs">{report.lines.map((l, i) => <li key={i} className={l.startsWith("✓") ? "text-ok" : "text-danger-ink"}>{l}</li>)}</ul>}
        <p className="text-xs text-ink-faint">You get one reminder each morning with the day&apos;s shift. {push?.devices ? `${push.devices} device${push.devices === 1 ? "" : "s"} signed up.` : ""}</p>
      </div>
    </section>
  );
}

/** Sends a test email and shows the provider's answer, so a missing or refused email is explained. */
function EmailCheck({ info, defaultTo }: { info: Info | null; defaultTo: string }) {
  const [to, setTo] = useState(defaultTo);
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => { if (defaultTo) setTo(defaultTo); }, [defaultTo]);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setOut(null);
    const r = await fetch("/api/account/test-email", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ to }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setOut({ ok: false, text: j?.error?.message ?? "Couldn't send." }); return; }
    setOut(j.ok
      ? { ok: true, text: `Sent to ${to}. If it isn't in your inbox within a minute, check Spam and Promotions.` }
      : { ok: false, text: j.message ?? "The email provider refused it." });
  };
  const e = info?.email;
  return (
    <section className={card} aria-labelledby="a8">
      <H2 id="a8" n={8} dot="var(--color-m-blue)">email delivery</H2>
      {!info ? <div className="skeleton h-16 w-full" /> : (
        <>
          <p className="text-[13px]">
            Email sending is <b className={e?.configured ? "text-ok" : "text-danger-ink"}>{e?.configured ? "set up" : "not set up"}</b>
            {e?.configured && <> · from <span className="text-ink-muted">{e.from}</span></>}
          </p>
          {!e?.configured && <p className="text-[13px] text-ink-muted">Add <b className="text-ink">RESEND_API_KEY</b> in Vercel → Settings → Environment Variables (tick Production), then redeploy. Until then no confirmation or reset email can be sent.</p>}
          {e?.configured && e.testSender && <p className="text-[13px] text-ink-muted">You&apos;re on Resend&apos;s test sender, which only delivers to the email you signed up to Resend with. Use that same email for CloudOps OS, or verify your own domain in Resend and set EMAIL_FROM.</p>}
          <form onSubmit={send} className="flex flex-wrap items-end gap-2">
            <label className="grid flex-1 gap-1 text-[13px]">Send a test to<input className="field h-10" type="email" value={to} onChange={(ev) => setTo(ev.target.value)} placeholder="you@example.com" /></label>
            <button className="btn btn-primary h-10" disabled={busy || !to}>{busy ? "Sending…" : "Send test email"}</button>
          </form>
          {out && <p role={out.ok ? "status" : "alert"} className={`text-[13px] ${out.ok ? "text-ok" : "text-danger-ink"}`}>{out.text}</p>}
        </>
      )}
    </section>
  );
}
