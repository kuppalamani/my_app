import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { HttpError } from "./http.js";

/**
 * API Gateway's JWT authorizer has already verified signature, issuer, audience and expiry.
 * Here we enforce authorization: only members of the Cognito "owner" group reach private data.
 */
export function requireOwner(event: Pick<APIGatewayProxyEventV2WithJWTAuthorizer, "requestContext">): { ownerId: string } {
  const claims = event.requestContext.authorizer?.jwt?.claims;
  if (!claims?.sub) throw new HttpError(401, "unauthenticated", "Sign in to continue.");
  const rawGroups = claims["cognito:groups"];
  const groups = Array.isArray(rawGroups)
    ? rawGroups.map(String)
    : String(rawGroups ?? "").replace(/^\[|\]$/g, "").split(/[\s,]+/).filter(Boolean);
  if (!groups.includes("owner")) throw new HttpError(403, "forbidden", "This workspace is restricted to its owner.");
  return { ownerId: String(claims.sub) };
}
