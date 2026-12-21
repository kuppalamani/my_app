/**
 * Test double used when STORE=pg: the real Postgres store (PGlite, in-process) behind the same
 * memoryDoc() API the tests already use. `store` mirrors what was written so tests that inspect
 * raw items keep working; every read goes through Postgres.
 */
import { pgliteDb, ensureSchema, type SqlDb } from "../../src/lib/sql.js";
import { pgDoc } from "../../src/lib/pg-doc.js";

let shared: Promise<SqlDb> | undefined;
const getDb = () => (shared ??= pgliteDb().then(async (db) => { await ensureSchema(db); return db; }));

export function memoryDoc() {
  const store = new Map<string, Record<string, any>>();
  const k = (pk: string, sk: string) => `${pk}|${sk}`;
  let doc: ReturnType<typeof pgDoc> | undefined;
  const init = (async () => { const db = await getDb(); await db.query("TRUNCATE items"); doc = pgDoc(db); })();
  return {
    store,
    async send(cmd: any): Promise<any> {
      await init;
      const out = await doc!.send(cmd);
      const i = cmd.input;
      for (const t of i.TransactItems ?? []) {
        if (t.Put) store.set(k(t.Put.Item.PK, t.Put.Item.SK), structuredClone(t.Put.Item));
        if (t.Delete) store.delete(k(t.Delete.Key.PK, t.Delete.Key.SK));
      }
      if (i.Item && !i.TransactItems) store.set(k(i.Item.PK, i.Item.SK), structuredClone(i.Item));
      return out;
    },
  };
}
