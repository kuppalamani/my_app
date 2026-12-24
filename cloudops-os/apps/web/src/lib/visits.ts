import "server-only";
import { getDb } from "./backend";

/**
 * Cookie-free visit counting for the /cloud page: one counter per day, page and source
 * (?src=ig). No IP address, user agent, cookie or ID is stored, so a visitor cannot be followed.
 * The /kids page is never counted.
 */
export const VISITS_SQL = `CREATE TABLE IF NOT EXISTS page_visits (
  day date NOT NULL,
  page text NOT NULL,
  src text NOT NULL,
  n integer NOT NULL DEFAULT 0,
  PRIMARY KEY (day, page, src)
)`;

export const COUNTED_PAGES = ["cloud"] as const;
export const cleanSrc = (s: unknown) => (typeof s === "string" && /^[a-z0-9_-]{1,24}$/i.test(s) ? s.toLowerCase() : "direct");

let ready: Promise<void> | undefined;
async function db() {
  const d = await getDb();
  ready ??= d.query(VISITS_SQL).then(() => undefined);
  await ready.catch(() => { ready = undefined; });
  return d;
}

export async function countVisit(page: string, src: string) {
  const d = await db();
  await d.query(
    `INSERT INTO page_visits (day, page, src, n) VALUES ((now() AT TIME ZONE 'Asia/Kolkata')::date, $1, $2, 1)
     ON CONFLICT (day, page, src) DO UPDATE SET n = page_visits.n + 1`, [page, src]);
}

export async function visitSummary(days = 30) {
  const d = await db();
  const r = await d.query(
    `SELECT to_char(day, 'YYYY-MM-DD') AS day, page, src, n FROM page_visits
     WHERE day >= (now() AT TIME ZONE 'Asia/Kolkata')::date - $1::int ORDER BY day`, [days]);
  return (r.rows as Array<{ day: string; page: string; src: string; n: number }>).map((x) => ({ ...x, n: Number(x.n) }));
}
