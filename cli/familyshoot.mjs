#!/usr/bin/env node
import { parseArgs } from "node:util";
import { createServer } from "node:http";
import { randomBytes, createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile, unlink, chmod } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const commands = {
  login: "Open the browser and connect this read-only CLI.",
  logout: "Revoke this CLI session and remove local credentials.",
  "auth status": "Check current admin access and expiry.",
  doctor: "Check service, login, and aggregate report access.",
  stats: "Overview of usage, purchases, and preview conversion.",
  usage: "Shoot requests, outcomes, users, and image counts.",
  sales: "Credit purchases, gifts, refunds, and current subscriptions.",
  styles: "Image use and ratings by theme and art style.",
  feedback: "Aggregate ratings by style, model, or method.",
  funnel: "Preview-to-purchase conversion for mature cohorts.",
  catalog: "Current public product descriptions and offers.",
  "content opportunities": "Content suggestions with aggregate evidence.",
  "content evidence": "Evidence for one style; requires --style.",
  commands: "List commands and filters for agents.",
};
const optionSpec = {
  help: { type: "boolean", short: "h" },
  json: { type: "boolean" },
  agent: { type: "boolean" },
  "base-url": { type: "string" },
  days: { type: "string" },
  type: { type: "string" },
  "group-by": { type: "string" },
  rating: { type: "string" },
  style: { type: "string" },
  "min-ratings": { type: "string" },
  sort: { type: "string" },
  window: { type: "string" },
  compare: { type: "string" },
};
const periodOptions = ["days", "compare"];
export const commandFilters = {
  login: [],
  logout: [],
  "auth status": [],
  doctor: [],
  commands: [],
  catalog: [],
  stats: [...periodOptions, "window"],
  usage: [...periodOptions, "type"],
  sales: periodOptions,
  styles: [...periodOptions, "type", "style", "sort", "min-ratings", "group-by"],
  feedback: [...periodOptions, "type", "style", "sort", "min-ratings", "group-by", "rating"],
  funnel: [...periodOptions, "window"],
  "content opportunities": [...periodOptions, "min-ratings"],
  "content evidence": [...periodOptions, "style"],
};
export function normalizeOrigin(value) {
  const u = new URL(value);
  if (
    u.username ||
    u.password ||
    u.pathname !== "/" ||
    u.search ||
    u.hash ||
    (u.protocol !== "https:" &&
      !(u.protocol === "http:" && ["localhost", "127.0.0.1"].includes(u.hostname)))
  )
    throw new Error("Use an HTTPS origin, or HTTP localhost for development.");
  return u.origin;
}
function processText(command, args, input, env = process.env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true, stdio: ["pipe", "pipe", "pipe"], env });
    let result = "";
    child.stdout.on("data", (chunk) => {
      result += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0
        ? resolve(result.trim())
        : reject(new Error("Operating system credential operation failed.")),
    );
    child.stdin.end(input);
  });
}
export async function protect(value, decrypt = false) {
  if (process.platform !== "win32") return value;
  const script = decrypt
    ? "[void][Reflection.Assembly]::LoadWithPartialName('System.Security'); $v=[Convert]::FromBase64String([Console]::In.ReadToEnd()); [Console]::Out.Write([Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect($v,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)))"
    : "[void][Reflection.Assembly]::LoadWithPartialName('System.Security'); $v=[Text.Encoding]::UTF8.GetBytes([Console]::In.ReadToEnd()); [Console]::Out.Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect($v,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)))";
  return processText(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-Command", script],
    value,
  );
}
function credentialPath(origin) {
  return join(
    homedir(),
    ".config",
    "familyshoot",
    `${createHash("sha256").update(origin).digest("hex").slice(0, 24)}.json`,
  );
}
async function credentials(origin, save) {
  const path = credentialPath(origin);
  if (save) {
    await mkdir(join(homedir(), ".config", "familyshoot"), { recursive: true, mode: 0o700 });
    const value = await protect(JSON.stringify(save));
    await writeFile(path, value, { mode: 0o600 });
    if (process.platform !== "win32") await chmod(path, 0o600);
    return save;
  }
  try {
    return JSON.parse(await protect(await readFile(path, "utf8"), true));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw new Error("Cannot read saved credentials. Run familyshoot login.");
  }
}
async function request(origin, path, { token, method = "GET", body } = {}) {
  const response = await fetch(`${origin}${path}`, {
    method,
    redirect: "error",
    signal: AbortSignal.timeout(30000),
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json();
  if (!response.ok || !result.ok) {
    const error = new Error(result.error || `Request failed (${response.status}).`);
    error.code = result.code || "API_ERROR";
    throw error;
  }
  return result;
}
async function openBrowser(url) {
  if (process.platform === "win32")
    return processText(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "[void][Diagnostics.Process]::Start($env:FAMILYSHOOT_LOGIN_URL)",
      ],
      "",
      { ...process.env, FAMILYSHOOT_LOGIN_URL: url },
    );
  return processText(process.platform === "darwin" ? "open" : "xdg-open", [url], "");
}
export async function login(origin) {
  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  let resolveCode, rejectCode;
  const received = new Promise((resolve, reject) => {
    resolveCode = resolve;
    rejectCode = reject;
  });
  const server = createServer((req, res) => {
    const u = new URL(req.url, "http://127.0.0.1");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    if (
      req.method !== "GET" ||
      u.pathname !== "/callback" ||
      u.searchParams.get("state") !== state
    ) {
      res.writeHead(400);
      res.end("Invalid callback.");
      return;
    }
    const code = u.searchParams.get("code");
    if (!/^[A-Za-z0-9_-]{43}$/.test(code ?? "")) {
      res.writeHead(400);
      res.end("Invalid authorization code.");
      return;
    }
    res.end("Familyshoot authorization received. Return to your terminal.");
    resolveCode(code);
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const redirect = `http://127.0.0.1:${server.address().port}/callback`;
  const url = new URL("/cli/authorize", origin);
  url.search = new URLSearchParams({
    state,
    code_challenge: challenge,
    redirect_uri: redirect,
  }).toString();
  const timer = setTimeout(
    () => rejectCode(new Error("Login timed out. Run familyshoot login again.")),
    180000,
  );
  try {
    console.error(`Opening browser. If needed, open this URL on this computer:\n${url}`);
    void openBrowser(url.toString()).catch(() => console.error("Open the URL above to sign in."));
    const code = await received;
    const result = await request(origin, "/api/agent/auth/token", {
      method: "POST",
      body: { code, verifier, redirect_uri: redirect },
    });
    try {
      await credentials(origin, result.data);
    } catch (error) {
      await request(origin, "/api/agent/auth/session", {
        method: "DELETE",
        token: result.data.token,
      }).catch(() => {});
      throw error;
    }
    return {
      ok: true,
      data: {
        authenticated: true,
        scope: result.data.scope,
        expiresAt: result.data.expiresAt,
        storage:
          process.platform === "win32" ? "Windows DPAPI, current user" : "User-only file (0600)",
      },
    };
  } finally {
    clearTimeout(timer);
    server.closeAllConnections();
    server.close();
  }
}
export async function main(args = process.argv.slice(2)) {
  const { values, positionals, tokens } = parseArgs({
    args,
    options: optionSpec,
    allowPositionals: true,
    strict: true,
    tokens: true,
  });
  let command = positionals.join(" ");
  if (command === "auth login") command = "login";
  if (command === "auth logout") command = "logout";
  const seen = new Set();
  for (const token of tokens) {
    if (token.kind !== "option") continue;
    if (seen.has(token.name))
      throw Object.assign(new Error(`Repeated option: --${token.name}`), {
        code: "INVALID_FILTER",
      });
    seen.add(token.name);
  }
  if (commands[command] && !values.help) {
    for (const key of Object.keys(values)) {
      if (!["agent", "json", "base-url", "help", ...commandFilters[command]].includes(key))
        throw Object.assign(new Error(`${command} does not support --${key}.`), {
          code: "INVALID_FILTER",
        });
    }
  }
  const machine = values.json || values.agent || !process.stdout.isTTY;
  const emit = (result) => {
    if (machine) console.log(JSON.stringify(result, null, 2));
    else {
      console.log(`Familyshoot — ${command || "help"}\n`);
      printHuman(result.data ?? result);
      if (result.meta) printHuman(result.meta, "Report details");
      if (result.previous) printHuman(result.previous, "Previous period");
      for (const item of result.breadcrumbs ?? []) console.log(`\n${item.action}: ${item.cmd}`);
    }
  };
  if (values.help || !command || command === "commands") {
    emit({
      ok: true,
      version: "1",
      data: {
        commands,
        commandFilters,
        options: {
          days: "1–365, default 30",
          type: "all | free | credit",
          "group-by": "style | model | method",
          rating: "all | up | down",
          style: "Theme ID",
          sort: "usage | dislike-rate",
          "min-ratings": "1–10000",
          window: "7d | 30d",
          compare: "none | previous",
          "base-url": "HTTPS origin; HTTP localhost allowed",
          agent: "JSON with evidence metadata; never prompts during reports",
        },
      },
    });
    return;
  }
  if (!commands[command]) throw new Error("Unknown command. Run familyshoot --help.");
  const origin = normalizeOrigin(
    values["base-url"] ?? process.env.FAMILYSHOOT_URL ?? "https://familyshoot.com",
  );
  if (command === "login") {
    emit(await login(origin));
    return;
  }
  const saved = await credentials(origin);
  if (!saved?.token) {
    const e = new Error("Run familyshoot login.");
    e.code = "AUTH_REQUIRED";
    throw e;
  }
  if (command === "logout") {
    try {
      await request(origin, "/api/agent/auth/session", { token: saved.token, method: "DELETE" });
    } catch (error) {
      if (error.code !== "AUTH_REQUIRED") throw error;
    }
    await unlink(credentialPath(origin));
    emit({ ok: true, data: { loggedOut: true } });
    return;
  }
  if (command === "auth status") {
    emit(await request(origin, "/api/agent/auth/session", { token: saved.token }));
    return;
  }
  if (command === "doctor") {
    await request(origin, "/api/agent/auth/session", { token: saved.token });
    await request(origin, "/api/agent/reports/usage?days=1", { token: saved.token });
    emit({ ok: true, data: { origin, authentication: "ok", reports: "ok", scope: "stats:read" } });
    return;
  }
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values))
    if (!["agent", "json", "base-url", "help"].includes(key)) params.set(key, value);
  emit(
    await request(origin, `/api/agent/reports/${command.replaceAll(" ", "-")}?${params}`, {
      token: saved.token,
    }),
  );
}
function printHuman(value, label = "") {
  if (label) console.log(`\n${label}:`);
  if (Array.isArray(value)) {
    if (
      value.length &&
      value.every(
        (row) =>
          row &&
          typeof row === "object" &&
          Object.values(row).every((v) => v === null || typeof v !== "object"),
      )
    )
      console.table(value);
    else for (const item of value) printHuman(item);
    if (!value.length) console.log("No matching records.");
    return;
  }
  if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      if (item && typeof item === "object") printHuman(item, key);
      else console.log(`${key}: ${item === null ? "unavailable" : item}`);
    }
    return;
  }
  console.log(value);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch((error) => {
    console.log(
      JSON.stringify({
        ok: false,
        code: error.code ?? "CLI_ERROR",
        error: error.message,
        hint: "Run familyshoot --help or familyshoot doctor.",
      }),
    );
    process.exitCode = error.code === "AUTH_REQUIRED" ? 2 : 1;
  });
