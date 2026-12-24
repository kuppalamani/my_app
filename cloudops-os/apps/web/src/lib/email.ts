import "server-only";

/**
 * Sends one transactional email (verification, password reset, security notices).
 * Uses Resend's HTTP API when RESEND_API_KEY is set. Without a key, local development prints
 * the message to the server log; production refuses, so a reset link is never silently lost.
 */
export async function sendEmail(msg: { to: string; subject: string; text: string }): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || "CloudOps OS <onboarding@resend.dev>";
  if (!key) {
    if (process.env.NODE_ENV === "production") {
      console.error(`[email] not sent to ${msg.to}: RESEND_API_KEY is not set`);
      throw new Error("Email is not configured. Add RESEND_API_KEY in Vercel → Settings → Environment Variables, then redeploy.");
    }
    console.info(`\n[email to ${msg.to}] ${msg.subject}\n${msg.text}\n`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ from, to: [msg.to], subject: msg.subject, text: msg.text }),
  });
  if (!res.ok) {
    // Resend explains the refusal in plain words, e.g. that the test sender only delivers to your own address.
    const detail = await res.json().then((j: { message?: string }) => j?.message ?? "").catch(() => "");
    console.error(`[email] Resend refused (${res.status}) sending to ${msg.to}: ${detail}`);
    throw new Error(`Email could not be sent (${res.status})${detail ? `: ${detail}` : ""}`);
  }
}

/** Where email setup stands, for the account page. Never returns the key itself. */
export const emailStatus = () => ({
  configured: !!process.env.RESEND_API_KEY,
  from: process.env.EMAIL_FROM || "CloudOps OS <onboarding@resend.dev>",
  testSender: !process.env.EMAIL_FROM,
});
