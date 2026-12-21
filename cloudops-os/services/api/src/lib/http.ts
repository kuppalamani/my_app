import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from "aws-lambda";

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

const SECURITY_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "strict-transport-security": "max-age=63072000; includeSubDomains; preload",
};

export function json(status: number, body: unknown, headers: Record<string, string> = {}): APIGatewayProxyStructuredResultV2 {
  return { statusCode: status, headers: { ...SECURITY_HEADERS, ...headers }, body: JSON.stringify(body) };
}

type BodyEvent = Pick<APIGatewayProxyEventV2, "body" | "isBase64Encoded">;

export function parseBody(event: BodyEvent): unknown {
  if (!event.body) return {};
  const raw = event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body;
  if (raw.length > 256_000) throw new HttpError(413, "payload_too_large", "Request body is larger than 256 KB.");
  try {
    return JSON.parse(raw);
  } catch {
    throw new HttpError(400, "invalid_json", "Request body is not valid JSON.");
  }
}

export function requestIds(event: Pick<APIGatewayProxyEventV2, "headers" | "requestContext">) {
  const requestId = event.requestContext.requestId;
  const correlationId = event.headers?.["x-correlation-id"] ?? requestId;
  return { requestId, correlationId };
}
