import { timingSafeEqual } from "node:crypto";

/**
 * Accept only same-site absolute paths for post-sign-in redirects. Browsers and
 * the WHATWG URL parser treat a backslash like a forward slash, so "/\\evil.com"
 * resolves to another origin just like "//evil.com" does. An empty path segment
 * is refused anywhere in the path, because removing a locale prefix from
 * "/de//evil.com" would otherwise leave "//evil.com".
 */
export function safeNextPath(value: unknown, fallback = "/studio/album") {
  if (typeof value !== "string" || !value.startsWith("/")) return fallback;
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return fallback;
  if (value.split(/[?#]/, 1)[0].includes("//")) return fallback;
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
  "ApiError",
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
 * or schema details, and provider or configuration errors carry upstream URLs,
 * response bodies, or environment variable names, so those get the generic
 * fallback instead. The original error is logged, since the client no longer
 * sees it.
 */
export function publicErrorMessage(error: unknown, fallback: string) {
  if (isPublicError(error)) return error.message;
  console.error("[request] internal error hidden from response", error);
  return fallback;
}

function isPublicError(error: unknown): error is Error {
  if (!(error instanceof Error) || !error.message) return false;
  if (error.cause !== undefined || "$metadata" in error) return false;
  if (INTERNAL_ERROR_NAMES.has(error.name) || INTERNAL_ERROR_NAMES.has(error.constructor.name)) {
    return false;
  }
  if (/^Failed query|R2 object missing/i.test(error.message)) return false;
  // Upstream URLs and SCREAMING_SNAKE environment variable names.
  if (/https?:\/\/|\b[A-Z][A-Z0-9]*_[A-Z0-9_]+\b/.test(error.message)) return false;
  return true;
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
