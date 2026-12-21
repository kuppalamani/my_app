import { GetSecretValueCommand, SecretsManagerClient } from "@aws-sdk/client-secrets-manager";
import { doc, TABLE } from "../lib/db.js";
import { makePublicHandler, clientIp, fromTrustedEdge } from "../api/public-api.js";

export { clientIp, fromTrustedEdge };

/** AWS Lambda entry (no authorizer). Turnstile secret read once per cold start from Secrets Manager. */
const sm = new SecretsManagerClient({});
let secret: Promise<string> | undefined;
export const handler = makePublicHandler(doc, TABLE, {
  turnstileSecret: async () => (await (secret ??= process.env.TURNSTILE_SECRET_ARN
    ? sm.send(new GetSecretValueCommand({ SecretId: process.env.TURNSTILE_SECRET_ARN })).then((r) => r.SecretString ?? "")
    : Promise.resolve(""))) || undefined,
});
