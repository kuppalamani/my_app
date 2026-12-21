/** Structured JSON logging with request/correlation ids and value masking. */
const SECRET_KEYS = /token|secret|password|authorization|cookie|whatsappNumber|accountId|roleArn/i;

function mask(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(mask);
  if (v && typeof v === "object")
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, SECRET_KEYS.test(k) ? "***" : mask(x)]));
  return v;
}

export function logger(ctx: { requestId: string; correlationId?: string; route?: string }) {
  const emit = (level: string, msg: string, extra?: Record<string, unknown>) =>
    console.log(JSON.stringify({ level, msg, ts: new Date().toISOString(), ...ctx, ...(extra ? (mask(extra) as object) : {}) }));
  return {
    info: (m: string, e?: Record<string, unknown>) => emit("info", m, e),
    warn: (m: string, e?: Record<string, unknown>) => emit("warn", m, e),
    error: (m: string, e?: Record<string, unknown>) => emit("error", m, e),
  };
}
export type Logger = ReturnType<typeof logger>;
