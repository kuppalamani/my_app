import { doc, TABLE } from "../lib/db.js";
import { createRepo } from "../lib/repo.js";
import { createLearning } from "../lib/learning.js";
import { createNotifier } from "../lib/notifier.js";
import { whatsappFromSecret } from "../lib/whatsapp-secret.js";
import { youtubeFromKey } from "../api/youtube-guard.js";
import { makeOwnerHandler } from "../api/owner-api.js";
import { GetSecretValueCommand, SecretsManagerClient } from "@aws-sdk/client-secrets-manager";

export { makeOwnerHandler };

/** AWS Lambda entry. YouTube key from Secrets Manager, read once per cold start. Empty secret = import turned off. */
const sm = new SecretsManagerClient({});
let ytKey: Promise<string> | undefined;
const youtube = youtubeFromKey(() => (ytKey ??= process.env.YOUTUBE_SECRET_ARN
  ? sm.send(new GetSecretValueCommand({ SecretId: process.env.YOUTUBE_SECRET_ARN })).then((r) => (r.SecretString ?? "").trim()).catch(() => "")
  : Promise.resolve("")));

const repo = createRepo(doc, TABLE);
export const handler = makeOwnerHandler(repo, createLearning(repo, { youtube }), createNotifier(repo, { sender: whatsappFromSecret }));
