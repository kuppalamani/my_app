import type { APIGatewayProxyResultV2 } from "aws-lambda";
import { DescribeTableCommand, DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { json } from "../lib/http.js";

const ddb = new DynamoDBClient({});

/** GET /health — used by the CloudWatch Synthetics canary and the CI smoke test. */
export const handler = async (): Promise<APIGatewayProxyResultV2> => {
  const started = Date.now();
  try {
    const t = await ddb.send(new DescribeTableCommand({ TableName: process.env.TABLE_NAME }));
    return json(200, { status: "ok", table: t.Table?.TableStatus, version: process.env.APP_VERSION ?? "dev", latencyMs: Date.now() - started });
  } catch {
    return json(503, { status: "degraded", component: "dynamodb", latencyMs: Date.now() - started });
  }
};
