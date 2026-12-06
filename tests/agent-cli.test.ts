import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync, spawnSync } from "node:child_process";
import { normalizeOrigin, protect } from "../cli/familyshoot.mjs";

test("CLI discovery returns clean machine-readable JSON without login", () => {
  const raw = execFileSync(process.execPath, ["cli/familyshoot.mjs", "commands", "--agent"], {
    encoding: "utf8",
  });
  const result = JSON.parse(raw);
  assert.equal(result.ok, true);
  assert.ok(result.data.commands["content evidence"]);
  assert.ok(result.data.options.agent.includes("metadata"));
});

test("CLI rejects ignored and repeated filters before login or network access", () => {
  for (const args of [
    ["login", "--days", "3"],
    ["sales", "--type", "free"],
    ["usage", "--days", "2", "--days", "3"],
  ]) {
    const result = spawnSync(process.execPath, ["cli/familyshoot.mjs", ...args, "--agent"], {
      encoding: "utf8",
    });
    assert.equal(result.status, 1);
    assert.equal(JSON.parse(result.stdout).code, "INVALID_FILTER");
    assert.equal(result.stderr, "");
  }
});
test("CLI rejects remote HTTP and credentials in server URLs", () => {
  for (const url of [
    "http://example.com",
    "https://user:pass@example.com",
    "https://example.com/path",
    "https://example.com/?token=x",
  ])
    assert.throws(() => normalizeOrigin(url));
  assert.equal(normalizeOrigin("https://familyshoot.com"), "https://familyshoot.com");
  assert.equal(normalizeOrigin("http://localhost:3010"), "http://localhost:3010");
});

test(
  "Windows credential protection round trips without storing plain text",
  { skip: process.platform !== "win32" },
  async () => {
    const fake = JSON.stringify({ token: "fake-test-credential" });
    const encrypted = await protect(fake);
    assert.notEqual(encrypted, fake);
    assert.equal(await protect(encrypted, true), fake);
  },
);
