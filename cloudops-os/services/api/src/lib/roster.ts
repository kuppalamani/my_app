import { z } from "zod";
import { ENTITIES, parseRosterCsv, type StoredRecord } from "@cloudops/core";
import type { Repo, RepoCtx } from "./repo.js";
import { HttpError } from "./http.js";

const S = ENTITIES.RosterShift;
const Body = z.object({ csv: z.string().min(1, "Paste or upload a CSV file.").max(200_000, "The file is too large (200 KB max)."), apply: z.boolean().default(false) }).strict();
const FIELDS = ["status", "shift", "startTime", "endTime"] as const;

/**
 * Roster CSV import. With apply=false it only reports what would change; with apply=true it writes.
 * Existing days are updated in place (one record per date), new days are created. Rows with errors
 * block the whole import so a half-applied roster never happens.
 */
export function createRoster(repo: Repo) {
  async function importCsv(ctx: RepoCtx, body: unknown) {
    const parsed = Body.safeParse(body);
    if (!parsed.success) throw new HttpError(422, "validation_failed", parsed.error.issues[0]?.message ?? "Invalid request.");
    const { rows, errors } = parseRosterCsv(parsed.data.csv);

    const existing = new Map<string, StoredRecord>();
    for (const r of await repo.listAll(S, ctx.ownerId)) existing.set(String(r.date), r);

    const plan = rows.map((row) => {
      const cur = existing.get(row.date);
      const changed = !cur || FIELDS.some((f) => (cur[f] ?? undefined) !== (row[f] ?? undefined));
      return { ...row, action: !cur ? "create" : changed ? "update" : "unchanged" } as const;
    });
    const summary = {
      create: plan.filter((p) => p.action === "create").length,
      update: plan.filter((p) => p.action === "update").length,
      unchanged: plan.filter((p) => p.action === "unchanged").length,
    };
    if (!parsed.data.apply) return { applied: false, rows: plan, errors, summary };
    if (errors.length) throw new HttpError(422, "roster_csv_invalid", `Fix ${errors.length} row${errors.length === 1 ? "" : "s"} before importing.`);
    if (!rows.length) throw new HttpError(422, "roster_csv_empty", "There are no rows to import.");

    for (const p of plan) {
      const data = { date: p.date, status: p.status, shift: p.shift, startTime: p.startTime, endTime: p.endTime, source: "csv" as const };
      const cur = existing.get(p.date);
      if (!cur) await repo.create(S, ctx, Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined)));
      else if (p.action === "update") {
        // Replace the day's shift fields so stale ones go (for example times on a day that became a week off).
        const base = Object.fromEntries(Object.entries(cur).filter(([k]) => !(FIELDS as readonly string[]).includes(k))) as StoredRecord;
        const fresh = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));
        S.schema.partial().strict().parse(fresh);
        await repo.saveServerFields(S, ctx, base, fresh, "update");
      }
    }
    return { applied: true, rows: plan, errors: [], summary };
  }
  return { importCsv };
}
export type Roster = ReturnType<typeof createRoster>;
