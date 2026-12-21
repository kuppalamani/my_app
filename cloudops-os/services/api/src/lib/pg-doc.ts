/**
 * Postgres implementation of the handful of DynamoDB document-client commands the repository and
 * public API use (Get, Query, TransactWrite, Put, and the rate-limit Update). Keeping that small
 * surface means every rule in the repository (versions, public projections, audit) is unchanged.
 * Commands are recognised by their input shape, not class names, so bundling can't break it.
 */
import type { Sql, SqlDb } from "./sql.js";

type Item = Record<string, any>;
const cancel = (name: string) => Object.assign(new Error(name), { name });
const LIKE_ESCAPE = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

function columns(item: Item) {
  return [
    item.PK, item.SK, item.GSI1PK ?? null, item.GSI1SK ?? null, item.GSI2PK ?? null, item.GSI2SK ?? null,
    JSON.stringify(item), typeof item.ttl === "number" ? new Date(item.ttl * 1000).toISOString() : null,
  ];
}
const UPSERT = `INSERT INTO items (pk, sk, gsi1pk, gsi1sk, gsi2pk, gsi2sk, data, expires_at)
  VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8)`;
const SET_ALL = `gsi1pk=EXCLUDED.gsi1pk, gsi1sk=EXCLUDED.gsi1sk, gsi2pk=EXCLUDED.gsi2pk, gsi2sk=EXCLUDED.gsi2sk,
  data=EXCLUDED.data, expires_at=EXCLUDED.expires_at`;

async function put(q: Sql, item: Item, cond?: { notExists?: boolean; version?: number }) {
  if (cond?.notExists) {
    const r = await q.query(`${UPSERT} ON CONFLICT (pk, sk) DO NOTHING`, columns(item));
    if (r.rowCount === 0) throw cancel("TransactionCanceledException");
    return;
  }
  if (cond?.version !== undefined) {
    const c = columns(item);
    const r = await q.query(
      `UPDATE items SET gsi1pk=$3, gsi1sk=$4, gsi2pk=$5, gsi2sk=$6, data=$7::jsonb, expires_at=$8
       WHERE pk=$1 AND sk=$2 AND (data->>'version')::int = $9`, [...c, cond.version]);
    if (r.rowCount === 0) throw cancel("TransactionCanceledException");
    return;
  }
  await q.query(`${UPSERT} ON CONFLICT (pk, sk) DO UPDATE SET ${SET_ALL}`, columns(item));
}

export function pgDoc(db: SqlDb, before: () => Promise<void> = async () => undefined) {
  return {
    async send(cmd: { input: Item }): Promise<any> {
      await before();
      const i = cmd.input;

      if (i.TransactItems) {
        await db.tx(async (q) => {
          for (const t of i.TransactItems as Item[]) {
            if (t.Put) {
              const ce = t.Put.ConditionExpression as string | undefined;
              await put(q, t.Put.Item, ce === "attribute_not_exists(PK)" ? { notExists: true }
                : t.Put.ExpressionAttributeValues?.[":v"] !== undefined ? { version: t.Put.ExpressionAttributeValues[":v"] } : undefined);
            } else if (t.Delete) {
              await q.query("DELETE FROM items WHERE pk=$1 AND sk=$2", [t.Delete.Key.PK, t.Delete.Key.SK]);
            } else throw new Error("pgDoc: unsupported transaction item");
          }
        });
        return {};
      }

      if (i.KeyConditionExpression) {
        const v = i.ExpressionAttributeValues as Item;
        const [pkCol, skCol] = i.IndexName === "GSI1" ? ["gsi1pk", "gsi1sk"] : i.IndexName === "GSI2" ? ["gsi2pk", "gsi2sk"] : ["pk", "sk"];
        const desc = i.ScanIndexForward === false;
        const params: unknown[] = [v[":pk"]];
        const where = [`${pkCol} = $1`];
        if (v[":e"] !== undefined) { params.push(`${LIKE_ESCAPE(String(v[":e"]))}%`); where.push(`${skCol} LIKE $${params.length}`); }
        if (i.IndexName) {
          where.push(`(data->'deletedAt' IS NULL OR data->'deletedAt' = 'null'::jsonb)`);
          if (v[":f"] !== undefined) where.push(`COALESCE((data->>'archived')::boolean, false) = false`);
        }
        const start = i.ExclusiveStartKey as Item | undefined;
        if (start) {
          params.push(start.s, start.k);
          where.push(`(${skCol}, sk) ${desc ? "<" : ">"} ($${params.length - 1}, $${params.length})`);
        }
        const limit = Math.min(Number(i.Limit ?? 1000), 1000);
        params.push(limit + 1);
        const r = await db.query<{ data: Item; s: string; sk: string }>(
          `SELECT data, ${skCol} AS s, sk FROM items WHERE ${where.join(" AND ")}
           ORDER BY ${skCol} ${desc ? "DESC" : "ASC"}, sk ${desc ? "DESC" : "ASC"} LIMIT $${params.length}`, params);
        const more = r.rows.length > limit;
        const rows = more ? r.rows.slice(0, limit) : r.rows;
        const last = rows.at(-1);
        return { Items: rows.map((x) => x.data), LastEvaluatedKey: more && last ? { s: last.s, k: last.sk } : undefined };
      }

      if (i.Key && i.UpdateExpression) {
        // Only the contact-form rate limiter uses Update: ADD hits :one with a ceiling of :max.
        if (!/ADD hits :one/.test(i.UpdateExpression)) throw new Error("pgDoc: unsupported update");
        const v = i.ExpressionAttributeValues as Item;
        const expires = new Date(Number(v[":ttl"]) * 1000).toISOString();
        const r = await db.query(
          `${UPSERT} ON CONFLICT (pk, sk) DO UPDATE
             SET data = jsonb_set(items.data, '{hits}', to_jsonb(COALESCE((items.data->>'hits')::int, 0) + 1)), expires_at = EXCLUDED.expires_at
             WHERE COALESCE((items.data->>'hits')::int, 0) < $9`,
          [i.Key.PK, i.Key.SK, null, null, null, null, JSON.stringify({ PK: i.Key.PK, SK: i.Key.SK, hits: 1 }), expires, v[":max"]]);
        if (r.rowCount === 0) throw cancel("ConditionalCheckFailedException");
        return {};
      }

      if (i.Item) { await put(db, i.Item); return {}; }

      if (i.Key) {
        const r = await db.query<{ data: Item }>("SELECT data FROM items WHERE pk=$1 AND sk=$2", [i.Key.PK, i.Key.SK]);
        return { Item: r.rows[0]?.data };
      }

      throw new Error("pgDoc: unsupported command");
    },
  };
}

/** Removes expired audit entries and rate-limit counters (what DynamoDB TTL did). */
export async function purgeExpired(db: Sql) {
  const r = await db.query("DELETE FROM items WHERE expires_at IS NOT NULL AND expires_at < now()");
  return r.rowCount;
}
