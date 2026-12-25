import { timingSafeEqual } from "node:crypto";

/**
 * Accept only same-site absolute paths for post-sign-in redirects. Browsers and
 * the WHATWG URL parser treat a backslash like a forward slash, so "/\\evil.com"
 * resolves to another origin just like "//evil.com" does.
 */
export function safeNextPath(value: string | null | undefined, fallback = "/studio/album") {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return fallback;
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return fallback;
  return value;
}

/**
 * Temporary upload keys are minted by the sign routes as
 * `<prefix>/<ownerId>/<nanoid(16)>`. Require that exact shape at finalize time
 * so a client cannot pass dot segments or a deeper key under its own prefix.
 */
export function isOwnedTempUploadKey(key: string, prefix: string, ownerId: string) {
  const base = `${prefix}/${ownerId}/`;
  return key.startsWith(base) && /^[A-Za-z0-9_-]{16}$/.test(key.slice(base.length));
}

const INTERNAL_ERROR_NAMES = new Set([
  "TypeError",
  "RangeError",
  "SyntaxError",
  "ReferenceError",
  "AbortError",
  "ZodError",
  "PostgresError",
  "DrizzleQueryError",
]);

/**
 * Route handlers show messages thrown by this app to users. Database, storage,
 * runtime, and schema-validation errors carry SQL text, parameters, object keys,
 * or schema details, so those get the generic fallback instead.
 */
export function publicErrorMessage(error: unknown, fallback: string) {
  if (!(error instanceof Error) || !error.message) return fallback;
  if (error.cause !== undefined || "$metadata" in error) return fallback;
  if (INTERNAL_ERROR_NAMES.has(error.name) || INTERNAL_ERROR_NAMES.has(error.constructor.name)) {
    return fallback;
  }
  if (/^Failed query|R2 object missing/i.test(error.message)) return fallback;
  return error.message;
}

/** Constant-time check of `Authorization: Bearer <CRON_SECRET>`. */
export function hasCronSecret(req: Request) {
  const secret = process.env.CRON_SECRET;
  const header = req.headers.get("authorization");
  if (!secret || !header) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(header);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Serialize JSON-LD for an inline script without letting data close the tag. */
export function serializeJsonLd(value: unknown) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}
