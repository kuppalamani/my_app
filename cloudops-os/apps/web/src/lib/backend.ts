import "server-only";
import { createBackend, pgDb, pgliteDb, type Backend, type CostSource, type SqlDb } from "@cloudops/api/vercel";

/**
 * The in-process API for the Vercel + Neon deployment, one per server instance.
 * DATABASE_URL (Neon) in production; locally without it, an on-disk PGlite database in .data/.
 */
let backend: Promise<Backend> | undefined;
let sharedDb: Promise<SqlDb> | undefined;

/** The one database connection for this server instance, shared by the API and sign-in. */
export function getDb(): Promise<SqlDb> {
  sharedDb ??= (async () => {
    const url = process.env.DATABASE_URL;
    if (!url && process.env.NODE_ENV === "production" && process.env.VERCEL)
      throw new Error("DATABASE_URL is not set. Add the Neon connection string in Vercel → Settings → Environment Variables.");
    const db = url ? pgDb(url) : await pgliteDb(process.env.PGLITE_DIR ?? ".data/pglite");
    if (url && process.env.VERCEL) {
      // Lets Vercel close idle Neon connections before a function instance is suspended.
      const { attachDatabasePool } = await import("@vercel/functions");
      attachDatabasePool(db.pool as never);
    }
    return db;
  })();
  sharedDb.catch(() => { sharedDb = undefined; });
  return sharedDb;
}

async function costSource(): Promise<CostSource | undefined> {
  const roleArn = process.env.AWS_ROLE_ARN;
  if (!roleArn) return undefined;
  const [{ awsCredentialsProvider }, { createCostExplorerSource }] = await Promise.all([
    import("@vercel/functions/oidc"), import("@cloudops/api/cost-explorer"),
  ]);
  // Short-lived credentials from Vercel's OIDC token; no AWS keys are stored anywhere.
  return createCostExplorerSource(awsCredentialsProvider({ roleArn }));
}

export function getBackend(): Promise<Backend> {
  backend ??= (async () => {
    const db = await getDb();
    return createBackend({
      db,
      youtubeKey: process.env.YOUTUBE_API_KEY,
      turnstileSecret: process.env.TURNSTILE_SECRET_KEY,
      whatsappConfig: process.env.WHATSAPP_CONFIG,
      costSource: await costSource(),
    });
  })();
  backend.catch(() => { backend = undefined; });
  return backend;
}
