/**
 * WhatsApp Business Cloud API (Meta). Only pre-approved templates are sent, because these
 * messages start the conversation. The access token never leaves the Lambda.
 */
export interface WhatsAppConfig {
  token: string;
  phoneNumberId: string;
  apiVersion?: string;
  language?: string;
  /** Optional renames if your approved templates have different names. */
  templates?: Partial<Record<"daily_briefing" | "reminder" | "roster_upload", string>>;
}
export interface WhatsAppSender {
  sendTemplate(to: string, template: "daily_briefing" | "reminder" | "roster_upload", params: string[]): Promise<{ messageId: string }>;
}
export class WhatsAppError extends Error {
  constructor(public status: number, public code: number | undefined, message: string, public retryable: boolean) { super(message); }
}

export function parseWhatsAppSecret(raw: string | undefined): WhatsAppConfig | null {
  if (!raw?.trim()) return null;
  try {
    const c = JSON.parse(raw) as Partial<WhatsAppConfig>;
    return c.token && c.phoneNumberId ? (c as WhatsAppConfig) : null;
  } catch {
    return null;
  }
}

export function createWhatsApp(cfg: WhatsAppConfig, fetchImpl: typeof fetch = fetch): WhatsAppSender {
  const version = cfg.apiVersion ?? "v23.0";
  return {
    async sendTemplate(to, template, params) {
      const res = await fetchImpl(`https://graph.facebook.com/${version}/${encodeURIComponent(cfg.phoneNumberId)}/messages`, {
        method: "POST",
        headers: { authorization: `Bearer ${cfg.token}`, "content-type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: to.replace(/^\+/, ""),
          type: "template",
          template: {
            name: cfg.templates?.[template] ?? template,
            language: { code: cfg.language ?? "en" },
            components: params.length ? [{ type: "body", parameters: params.map((text) => ({ type: "text", text })) }] : [],
          },
        }),
        signal: AbortSignal.timeout(8000),
      });
      const body = (await res.json().catch(() => ({}))) as { messages?: Array<{ id: string }>; error?: { message?: string; code?: number } };
      if (!res.ok || !body.messages?.[0]?.id) {
        // 429 and 5xx are worth retrying; 4xx (bad template, number not allowed, expired token) are not.
        const retryable = res.status === 429 || res.status >= 500;
        throw new WhatsAppError(res.status, body.error?.code, (body.error?.message ?? `WhatsApp returned ${res.status}`).slice(0, 400), retryable);
      }
      return { messageId: body.messages[0].id };
    },
  };
}
