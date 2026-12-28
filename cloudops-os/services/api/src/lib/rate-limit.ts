import { createHash } from "node:crypto";
import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { HttpError } from "./http.js";
import type { createRepo } from "./repo.js";

type Doc = Parameters<typeof createRepo>[0];

/** Counts requests per caller per hour. Only a hash of the caller's address is kept, for two hours. */
export async function hitLimit(doc: Doc, table: string, who: string, limitPerHour: number, message: string) {
  const key = createHash("sha256").update(who).digest("hex").slice(0, 32);
  try {
    await doc.send(new UpdateCommand({
      TableName: table, Key: { PK: `RATE#${key}`, SK: new Date().toISOString().slice(0, 13) },
      UpdateExpression: "ADD hits :one SET #ttl = :ttl",
      ConditionExpression: "attribute_not_exists(hits) OR hits < :max",
      ExpressionAttributeNames: { "#ttl": "ttl" },
      ExpressionAttributeValues: { ":one": 1, ":max": limitPerHour, ":ttl": Math.floor(Date.now() / 1000) + 7200 },
    }));
  } catch (e) {
    if ((e as Error).name === "ConditionalCheckFailedException") throw new HttpError(429, "rate_limited", message);
    throw e;
  }
}
