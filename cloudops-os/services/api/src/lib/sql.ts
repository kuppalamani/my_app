/**
 * Thin SQL layer so the same code runs on Neon (node-postgres) in production and on PGlite
 * (Postgres compiled to WebAssembly, in-process) for local development and tests.
 */
import pg from "pg";

export interface Sql {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<{ rows: T[]; rowCount: number }>;
}
export interface SqlDb extends Sql {
  /** Runs fn in one transaction; any throw rolls everything back. */
  tx<T>(fn: (q: Sql) => Promise<T>): Promise<T>;
  close(): Promise<void>;
  /** The node-postgres pool, when there is one (so the host can manage idle connections). */
  pool?: unknown;
  /** The PGlite instance, when running locally (shared with the sign-in library). */
  pglite?: unknown;
}

/**
 * One table holds every record, mirroring the single-table key design the repository was built
 * on: pk/sk identify an item, gsi1 lists an owner's records of one kind by date, gsi2 lists the
 * children of a parent. `data` keeps the whole item as JSON.
 */
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS items (
  pk text NOT NULL,
  sk text NOT NULL,
  gsi1pk text, gsi1sk text,
  gsi2pk text, gsi2sk text,
  data jsonb NOT NULL,
  expires_at timestamptz,
  PRIMARY KEY (pk, sk)
);
CREATE INDEX IF NOT EXISTS items_gsi1 ON items (gsi1pk, gsi1sk, sk) WHERE gsi1pk IS NOT NULL;
CREATE INDEX IF NOT EXISTS items_gsi2 ON items (gsi2pk, gsi2sk, sk) WHERE gsi2pk IS NOT NULL;
CREATE INDEX IF NOT EXISTS items_expiry ON items (expires_at) WHERE expires_at IS NOT NULL;
`;

const ready = new WeakMap<object, Promise<void>>();
/** Creates the table and indexes once per process. Safe to call on every request. */
export function ensureSchema(db: SqlDb): Promise<void> {
  let p = ready.get(db);
  if (!p) {
    p = (async () => { for (const stmt of SCHEMA.split(";").map((s) => s.trim()).filter(Boolean)) await db.query(stmt); })();
    p.catch(() => ready.delete(db));
    ready.set(db, p);
  }
  return p;
}

/** Neon or any Postgres. Use Neon's pooled connection string (host contains "-pooler"). */
export function pgDb(connectionString: string): SqlDb {
  const pool = new pg.Pool({ connectionString, max: 3, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 });
  const run = (c: pg.Pool | pg.PoolClient): Sql => ({
    async query(text, params) {
      const r = await c.query(text, params as unknown[]);
      return { rows: r.rows, rowCount: r.rowCount ?? 0 };
    },
  });
  return {
    ...run(pool),
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const out = await fn(run(client));
        await client.query("COMMIT");
        return out;
      } catch (e) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw e;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
    pool,
  };
}

/** In-process Postgres for local dev and tests. dataDir keeps data between runs; omit for memory. */
export async function pgliteDb(dataDir?: string): Promise<SqlDb> {
  const { PGlite } = await import("@electric-sql/pglite");
  if (dataDir) await (await import("node:fs/promises")).mkdir(dataDir, { recursive: true });
  const db = new PGlite(dataDir);
  type Q = { query: (t: string, p?: unknown[]) => Promise<{ rows: unknown[]; affectedRows?: number }> };
  const run = (c: Q): Sql => ({
    async query<T>(text: string, params?: unknown[]) {
      const r = await c.query(text, params);
      return { rows: r.rows as T[], rowCount: r.affectedRows ?? r.rows.length };
    },
  });
  // PGlite runs one statement at a time, so a simple queue keeps transactions from interleaving.
  let chain: Promise<unknown> = Promise.resolve();
  const serial = <T>(fn: () => Promise<T>) => { const p = chain.then(fn, fn); chain = p.catch(() => undefined); return p; };
  return {
    query: (t, p) => serial(() => run(db as unknown as Q).query(t, p)),
    tx: (fn) => serial(() => db.transaction((tx) => fn(run(tx as unknown as Q)))),
    close: () => db.close(),
    pglite: db,
  };
}
