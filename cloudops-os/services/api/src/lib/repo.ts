import { createHash, randomUUID } from "node:crypto";
import {
  DynamoDBDocumentClient, GetCommand, QueryCommand, TransactWriteCommand,
  type TransactWriteCommandInput,
} from "@aws-sdk/lib-dynamodb";
import {
  type EntityDef, type RedactionOptions, type StoredRecord, Visibility,
  ownerPk, PUBLIC_PK, itemSk, gsi1Pk, gsi1Sk, gsi2Pk, gsi2Sk, PARENT_FIELD, SORT_DATE_FIELD,
  toPublicProjection, isPublishable,
} from "@cloudops/core";
import { HttpError } from "./http.js";

type Doc = Pick<DynamoDBDocumentClient, "send">;
type Item = Record<string, unknown>;

const KEY_ATTRS = ["PK", "SK", "GSI1PK", "GSI1SK", "GSI2PK", "GSI2SK", "entity", "ttl"];
const strip = (item: Item | undefined) => {
  if (!item) return undefined;
  const out: Item = {};
  for (const [k, v] of Object.entries(item)) if (!KEY_ATTRS.includes(k)) out[k] = v;
  return out as StoredRecord;
};

function zodFail(err: { issues: Array<{ path: (string | number)[]; message: string }> }): never {
  throw new HttpError(422, "validation_failed", "Some fields need attention.",
    err.issues.map((i) => ({ field: i.path.join("."), message: i.message })));
}

export interface RepoCtx { ownerId: string; actor: string; requestId: string }

export function createRepo(doc: Doc, table: string) {
  async function redaction(ownerId: string): Promise<RedactionOptions> {
    const res = await doc.send(new GetCommand({ TableName: table, Key: { PK: ownerPk(ownerId), SK: "SETTINGS#redaction" } }));
    return { denylist: (res.Item?.denylist as string[] | undefined) ?? [] };
  }

  function indexAttrs(def: EntityDef, ownerId: string, rec: StoredRecord): Item {
    const sortField = SORT_DATE_FIELD[def.name];
    const sortDate = String((sortField && rec[sortField]) || rec.createdAt || "");
    const attrs: Item = { GSI1PK: gsi1Pk(ownerId, def.name), GSI1SK: gsi1Sk(sortDate, rec.id) };
    const parentField = PARENT_FIELD[def.name];
    const parentId = parentField ? rec[parentField] : undefined;
    if (typeof parentId === "string" && parentId) {
      attrs.GSI2PK = gsi2Pk(parentId);
      attrs.GSI2SK = gsi2Sk(def.name, Number(rec.order ?? 0), rec.id);
    }
    return attrs;
  }

  /** Writes the owner item, its public projection (or its removal) and an audit entry atomically. */
  async function write(def: EntityDef, ctx: RepoCtx, rec: StoredRecord, expectedVersion: number | null, action: string) {
    const items: NonNullable<TransactWriteCommandInput["TransactItems"]> = [
      {
        Put: {
          TableName: table,
          Item: { PK: ownerPk(ctx.ownerId), SK: itemSk(def.name, rec.id), entity: def.name, ...indexAttrs(def, ctx.ownerId, rec), ...rec },
          ...(expectedVersion === null
            ? { ConditionExpression: "attribute_not_exists(PK)" }
            : { ConditionExpression: "#v = :v", ExpressionAttributeNames: { "#v": "version" }, ExpressionAttributeValues: { ":v": expectedVersion } }),
        },
      },
    ];
    if (isPublishable(def)) {
      const projection = toPublicProjection(def, rec, await redaction(ctx.ownerId));
      items.push(
        projection
          ? { Put: { TableName: table, Item: { PK: PUBLIC_PK, SK: itemSk(def.name, rec.id), entity: def.name, ...projection, publishedAt: rec.updatedAt } } }
          : { Delete: { TableName: table, Key: { PK: PUBLIC_PK, SK: itemSk(def.name, rec.id) } } },
      );
    }
    const now = new Date();
    items.push({
      Put: {
        TableName: table,
        Item: {
          PK: ownerPk(ctx.ownerId), SK: `AUDIT#${now.toISOString()}#${ctx.requestId}#${def.name}`,
          entity: "AuditLog", actor: ctx.actor, action, entityName: def.name, entityId: rec.id,
          requestId: ctx.requestId, at: now.toISOString(),
          ttl: Math.floor(now.getTime() / 1000) + 400 * 86_400,
        },
      },
    });
    try {
      // Unique per request, record and version: retries of the same write are idempotent, while
      // several writes in one request (complete → unlock → recompute) never share a token.
      const token = createHash("sha256").update(`${ctx.requestId}|${def.name}|${rec.id}|${rec.version}`).digest("hex").slice(0, 36);
      await doc.send(new TransactWriteCommand({ TransactItems: items, ClientRequestToken: token }));
    } catch (e) {
      if ((e as Error).name === "TransactionCanceledException")
        throw new HttpError(409, "conflict", "This record changed since you opened it. Reload to see the latest version.");
      throw e;
    }
    return rec;
  }

  function crossValidate(def: EntityDef, rec: Item) {
    const msg = def.validate?.(rec);
    if (msg) throw new HttpError(422, "validation_failed", msg);
  }

  return {
    async get(def: EntityDef, ownerId: string, id: string) {
      const res = await doc.send(new GetCommand({ TableName: table, Key: { PK: ownerPk(ownerId), SK: itemSk(def.name, id) } }));
      const rec = strip(res.Item);
      if (!rec || rec.deletedAt) throw new HttpError(404, "not_found", `${def.name} ${id} was not found.`);
      return rec;
    },

    async list(def: EntityDef, ownerId: string, opts: { cursor?: string; limit?: number; parentId?: string; includeArchived?: boolean }) {
      const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
      const startKey = opts.cursor ? JSON.parse(Buffer.from(opts.cursor, "base64url").toString("utf8")) : undefined;
      const query = opts.parentId
        ? { IndexName: "GSI2", KeyConditionExpression: "GSI2PK = :pk AND begins_with(GSI2SK, :e)", ExpressionAttributeValues: { ":pk": gsi2Pk(opts.parentId), ":e": `${def.name}#` } as Item }
        : { IndexName: "GSI1", KeyConditionExpression: "GSI1PK = :pk", ExpressionAttributeValues: { ":pk": gsi1Pk(ownerId, def.name) } as Item };
      const res = await doc.send(new QueryCommand({
        TableName: table, ...query, Limit: limit, ExclusiveStartKey: startKey, ScanIndexForward: false,
        FilterExpression: opts.includeArchived
          ? "attribute_not_exists(deletedAt) OR deletedAt = :null"
          : "(attribute_not_exists(deletedAt) OR deletedAt = :null) AND (attribute_not_exists(archived) OR archived = :f)",
        ExpressionAttributeValues: { ...query.ExpressionAttributeValues, ":null": null, ...(opts.includeArchived ? {} : { ":f": false }) },
      }));
      // GSI2 is shared across owners' children by parent id, so double-check ownership.
      const items = (res.Items ?? []).filter((i) => i.PK === ownerPk(ownerId)).map((i) => strip(i)!);
      return {
        items,
        nextCursor: res.LastEvaluatedKey ? Buffer.from(JSON.stringify(res.LastEvaluatedKey)).toString("base64url") : null,
      };
    },

    /** opts.id gives a deterministic id; creating it twice fails with 409 (used to claim a notification once). */
    async create(def: EntityDef, ctx: RepoCtx, input: unknown, opts: { id?: string } = {}) {
      const parsed = def.schema.strict().safeParse(input);
      if (!parsed.success) zodFail(parsed.error);
      const now = new Date().toISOString();
      const rec: StoredRecord = {
        ...parsed.data,
        // New records are always private; publishing goes through the approval endpoint.
        ...("visibility" in def.schema.shape ? { visibility: "private" } : {}),
        id: opts.id ?? randomUUID(), ownerId: ctx.ownerId, createdAt: now, updatedAt: now, createdBy: ctx.actor,
        archived: false, deletedAt: null, visibilityApprovedAt: null, version: 1,
      };
      crossValidate(def, rec);
      return write(def, ctx, rec, null, "create");
    },

    async update(def: EntityDef, ctx: RepoCtx, id: string, patch: unknown, expectedVersion: number) {
      const parsed = def.schema.partial().strict().safeParse(patch);
      if (!parsed.success) zodFail(parsed.error);
      const data = parsed.data as Item;
      if ("visibility" in data && data.visibility !== "private")
        throw new HttpError(422, "approval_required", "Use 'Publish to portfolio' to make a record public.");
      const current = await this.get(def, ctx.ownerId, id);
      if (current.version !== expectedVersion)
        throw new HttpError(409, "conflict", "This record changed since you opened it. Reload to see the latest version.");
      const next: StoredRecord = {
        ...current, ...data, updatedAt: new Date().toISOString(), version: expectedVersion + 1,
        ...(data.visibility === "private" ? { visibilityApprovedAt: null } : {}),
      };
      crossValidate(def, next);
      return write(def, ctx, next, expectedVersion, "update");
    },

    async setVisibility(def: EntityDef, ctx: RepoCtx, id: string, body: unknown) {
      if (!isPublishable(def)) throw new HttpError(422, "not_publishable", `${def.name} records are always private.`);
      const parsed = Visibility.safeParse((body as Item)?.visibility);
      if (!parsed.success) throw new HttpError(422, "validation_failed", "visibility must be private, public or public_sanitized.");
      if (parsed.data !== "private" && (body as Item)?.confirm !== true)
        throw new HttpError(422, "confirmation_required", "Confirm you reviewed this record in recruiter preview before publishing.");
      const current = await this.get(def, ctx.ownerId, id);
      const next: StoredRecord = {
        ...current, visibility: parsed.data, updatedAt: new Date().toISOString(), version: (current.version as number) + 1,
        visibilityApprovedAt: parsed.data === "private" ? null : new Date().toISOString(),
      };
      crossValidate(def, next);
      return write(def, ctx, next, current.version as number, `visibility:${parsed.data}`);
    },

    async setArchived(def: EntityDef, ctx: RepoCtx, id: string, archived: boolean) {
      const current = await this.get(def, ctx.ownerId, id);
      const next = { ...current, archived, updatedAt: new Date().toISOString(), version: (current.version as number) + 1 };
      return write(def, ctx, next, current.version as number, archived ? "archive" : "unarchive");
    },

    /** Soft delete (record kept with deletedAt). Also withdraws any public projection. */
    async softDelete(def: EntityDef, ctx: RepoCtx, id: string) {
      const current = await this.get(def, ctx.ownerId, id);
      const now = new Date().toISOString();
      const next = { ...current, deletedAt: now, updatedAt: now, version: (current.version as number) + 1 };
      await write(def, ctx, next, current.version as number, "delete");
    },

    /** Every page of a listing (parent or owner index), capped to keep a Lambda call bounded. */
    async listAll(def: EntityDef, ownerId: string, opts: { parentId?: string; includeArchived?: boolean } = {}, cap = 2000) {
      const out: StoredRecord[] = [];
      let cursor: string | undefined;
      do {
        const page = await this.list(def, ownerId, { ...opts, limit: 200, cursor });
        out.push(...page.items);
        cursor = page.nextCursor ?? undefined;
      } while (cursor && out.length < cap);
      return out;
    },

    /**
     * Writes fields the server owns (derived progress, unlocks, completion stamps). Callers pass the
     * full record they read; the version check still protects against concurrent edits.
     */
    async saveServerFields(def: EntityDef, ctx: RepoCtx, current: StoredRecord, fields: Record<string, unknown>, action: string) {
      const next: StoredRecord = { ...current, ...fields, updatedAt: new Date().toISOString(), version: (current.version as number) + 1 };
      return write(def, ctx, next, current.version as number, action);
    },

    /** Reads only the PUBLIC partition. Used by both the public API and recruiter preview. */
    async listPublic() {
      const items: Item[] = [];
      let startKey: Item | undefined;
      do {
        const res = await doc.send(new QueryCommand({
          TableName: table, KeyConditionExpression: "PK = :pk", ExpressionAttributeValues: { ":pk": PUBLIC_PK }, ExclusiveStartKey: startKey,
        }));
        items.push(...(res.Items ?? []));
        startKey = res.LastEvaluatedKey;
      } while (startKey && items.length < 1000);
      return items.map((i) => ({ ...strip(i)!, entity: i.entity as string }));
    },
  };
}
export type Repo = ReturnType<typeof createRepo>;
