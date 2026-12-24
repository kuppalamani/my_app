import type { NextRequest } from "next/server";
import { getAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Better Auth's endpoints: sign-in, verification, reset, two-factor, passkeys, sessions. */
async function handle(req: NextRequest) {
  const auth = await getAuth();
  return auth.handler(req);
}
export { handle as GET, handle as POST };
