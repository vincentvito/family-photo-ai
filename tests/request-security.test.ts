import assert from "node:assert/strict";
import test from "node:test";
import {
  hasCronSecret,
  isOwnedTempUploadKey,
  publicErrorMessage,
  safeNextPath,
  serializeJsonLd,
} from "../src/lib/request-security";
import { localizePath } from "../src/lib/i18n/locales";

test("post-sign-in redirects stay on this site", () => {
  assert.equal(safeNextPath("/studio/gifts"), "/studio/gifts");
  assert.equal(safeNextPath("/redeem/FSAB-CD12?x=1#top"), "/redeem/FSAB-CD12?x=1#top");
  for (const value of [
    null,
    undefined,
    "",
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "/\\/evil.example",
    "/studio\\..\\evil",
    "/\tevil.example",
    "/\n/evil.example",
    "studio/album",
    "/de//evil.example",
    "/en//evil.example/x",
    "/studio//album",
    ["/studio/gifts", "/studio/album"],
  ]) {
    assert.equal(safeNextPath(value), "/studio/album", JSON.stringify(value));
  }
  // The URL parser is why a backslash is unsafe: it resolves to another origin.
  assert.equal(
    new URL("/\\evil.example", "https://familyshoot.com").origin,
    "https://evil.example",
  );
  assert.equal(
    new URL(safeNextPath("/\\evil.example"), "https://familyshoot.com").origin,
    "https://familyshoot.com",
  );
});

test("removing a locale prefix cannot produce a protocol-relative path", () => {
  for (const value of ["/de//evil.example", "/en//evil.example/x", "/de///evil.example"]) {
    const localized = localizePath(value, "en");
    assert.equal(localized.startsWith("//"), false, value);
    assert.equal(new URL(localized, "https://familyshoot.com").origin, "https://familyshoot.com");
  }
  assert.equal(localizePath("/de/studio/gifts?x=1", "en"), "/studio/gifts?x=1");
  assert.equal(
    safeNextPath("/redeem/AB?to=https://a.example//b"),
    "/redeem/AB?to=https://a.example//b",
  );
});

test("provider and configuration errors are not shown to clients", () => {
  const originalError = console.error;
  console.error = () => {};
  try {
    for (const message of [
      "Request to https://api.replicate.com/v1/predictions failed with status 422",
      "REPLICATE_API_TOKEN is not set",
      "Missing Cloudflare R2 env: CLOUDFLARE_BUCKET_API",
    ]) {
      assert.equal(publicErrorMessage(new Error(message), "Try again."), "Try again.", message);
    }
    assert.equal(
      publicErrorMessage(new Error("Choose up to 6 people or pets for one shot."), "Try again."),
      "Choose up to 6 people or pets for one shot.",
    );
  } finally {
    console.error = originalError;
  }
});

test("temporary upload keys must match the signed key shape", () => {
  const key = "tmp/uploads/user-1/AbCdEf12_-345678";
  assert.equal(isOwnedTempUploadKey(key, "tmp/uploads", "user-1"), true);
  assert.equal(
    isOwnedTempUploadKey(
      "tmp/uploads/temp:abcdefghijklmnopqrstu/AbCdEf12_-345678",
      "tmp/uploads",
      "temp:abcdefghijklmnopqrstu",
    ),
    true,
  );
  for (const bad of [
    "tmp/uploads/user-2/AbCdEf12_-345678",
    "tmp/uploads/user-1/../user-2/AbCdEf12_-345678",
    "tmp/uploads/user-1/../../generations/g/a.jpg",
    "tmp/uploads/user-1/",
    "tmp/uploads/user-1/short",
    "tmp/uploads/user-1/AbCdEf12_-345678/extra",
    "tmp/locations/user-1/AbCdEf12_-345678",
  ]) {
    assert.equal(isOwnedTempUploadKey(bad, "tmp/uploads", "user-1"), false, bad);
  }
});

test("route errors do not expose database, storage, or schema details", () => {
  const fallback = "Try again.";
  assert.equal(publicErrorMessage(new Error("Image not found"), fallback), "Image not found");

  class PreviewExpired extends Error {}
  assert.equal(
    publicErrorMessage(new PreviewExpired("This preview expired."), fallback),
    "This preview expired.",
  );

  const query = new Error('Failed query: select "id" from "user" where email = $1\nparams: a@b.c');
  assert.equal(publicErrorMessage(query, fallback), fallback);
  assert.equal(
    publicErrorMessage(new Error("wrapped", { cause: new Error("db") }), fallback),
    fallback,
  );
  assert.equal(publicErrorMessage(new TypeError("x is not a function"), fallback), fallback);
  assert.equal(
    publicErrorMessage(Object.assign(new Error("Access Denied"), { $metadata: {} }), fallback),
    fallback,
  );
  assert.equal(
    publicErrorMessage(Object.assign(new Error("[{}]"), { name: "ZodError" }), fallback),
    fallback,
  );
  assert.equal(
    publicErrorMessage(new Error("R2 object missing: uploads/p/a.jpg"), fallback),
    fallback,
  );
  assert.equal(publicErrorMessage("boom", fallback), fallback);
});

test("cron authorization requires the exact configured secret", () => {
  const previous = process.env.CRON_SECRET;
  const request = (value?: string) =>
    new Request("https://familyshoot.com/api/admin/cleanup-expired", {
      headers: value ? { authorization: value } : {},
    });
  try {
    process.env.CRON_SECRET = "cron-secret-value";
    assert.equal(hasCronSecret(request("Bearer cron-secret-value")), true);
    assert.equal(hasCronSecret(request("Bearer cron-secret-valuX")), false);
    assert.equal(hasCronSecret(request("Bearer cron-secret")), false);
    assert.equal(hasCronSecret(request()), false);
    delete process.env.CRON_SECRET;
    assert.equal(hasCronSecret(request("Bearer undefined")), false);
    assert.equal(hasCronSecret(request("Bearer ")), false);
  } finally {
    if (previous === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = previous;
  }
});

test("JSON-LD cannot close its script tag", () => {
  const html = serializeJsonLd({ headline: "</script><script>alert(1)</script>" });
  assert.equal(html.includes("<"), false);
  assert.deepEqual(JSON.parse(html), { headline: "</script><script>alert(1)</script>" });
});
