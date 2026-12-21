import { SecretsManagerClient, GetSecretValueCommand } from "@aws-sdk/client-secrets-manager";
import { createWhatsApp, parseWhatsAppSecret, type WhatsAppSender } from "./whatsapp.js";

const sm = new SecretsManagerClient({});
let cached: { at: number; sender: WhatsAppSender | null } | undefined;

/**
 * WhatsApp credentials from Secrets Manager (JSON: token, phoneNumberId, optional apiVersion,
 * language, templates). Re-read every 5 minutes so a new token takes effect without a deploy.
 * An empty or incomplete secret means "not connected": messages are logged, not sent.
 */
export async function whatsappFromSecret(): Promise<WhatsAppSender | null> {
  if (cached && Date.now() - cached.at < 5 * 60_000) return cached.sender;
  const arn = process.env.WHATSAPP_SECRET_ARN;
  let sender: WhatsAppSender | null = null;
  if (arn) {
    const raw = await sm.send(new GetSecretValueCommand({ SecretId: arn })).then((r) => r.SecretString).catch(() => undefined);
    const cfg = parseWhatsAppSecret(raw);
    sender = cfg ? createWhatsApp(cfg) : null;
  }
  cached = { at: Date.now(), sender };
  return sender;
}
