import assert from "node:assert/strict";
import test from "node:test";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { emailOTP } from "better-auth/plugins";
import { checkSignupEmail, isDisposableEmail } from "../src/lib/signup-email-policy";

test("signup policy checks domains without blocking normal email providers", () => {
  for (const email of [
    "test@ruutukf.com",
    "test@newglen.com",
    "test@tanpony.com",
    "test@ripelane.com",
    "test@ooynib.com",
    "test@bwmyga.com",
    "test@gmeenramy.com",
    "test@matzava.com",
    "TEST@NEWGLEN.COM",
    "TEST@RUUTUKF.COM",
    "test@sub.ruutukf.com",
    "test@mailinator.com",
  ]) {
    assert.equal(isDisposableEmail(email), true, email);
  }
  for (const email of [
    "test@gmail.com",
    "test@outlook.com",
    "test@icloud.com",
    "test@proton.me",
    "test@familyshoot.com",
    "ruutukf.com@gmail.com",
    "test@notruutukf.com",
  ]) {
    assert.equal(isDisposableEmail(email), false, email);
  }
});

test("Better Auth rejects new temporary-email users but permits existing users and normal signups", async () => {
  const database: Record<string, Record<string, unknown>[]> = {
    user: [
      {
        id: "existing",
        email: "existing@ruutukf.com",
        name: "Existing user",
        emailVerified: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ],
    account: [],
    session: [],
    verification: [],
  };
  const codes = new Map<string, string>();
  const auth = betterAuth({
    baseURL: "http://localhost:3010",
    secret: "signup-policy-test-secret-at-least-32-characters",
    database: memoryAdapter(database),
    databaseHooks: { user: { create: { before: checkSignupEmail } } },
    plugins: [
      emailOTP({
        async sendVerificationOTP({ email, otp }) {
          codes.set(email, otp);
        },
      }),
    ],
    rateLimit: { enabled: false },
  });
  async function post(path: string, body: Record<string, unknown>) {
    return auth.handler(
      new Request(`http://localhost:3010/api/auth${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    );
  }
  async function signIn(email: string) {
    const sent = await post("/email-otp/send-verification-otp", { email, type: "sign-in" });
    assert.equal(sent.status, 200);
    assert.ok(codes.get(email));
    return post("/sign-in/email-otp", { email, otp: codes.get(email) });
  }
  const blocked = await signIn("new@ruutukf.com");
  assert.equal(blocked.status, 400);
  assert.equal((await blocked.json()).code, "DISPOSABLE_EMAIL_NOT_ALLOWED");
  assert.equal(database.user.length, 1);
  assert.equal(database.session.length, 0);
  const newglen = await signIn("new@newglen.com");
  assert.equal(newglen.status, 400);
  assert.equal((await newglen.json()).code, "DISPOSABLE_EMAIL_NOT_ALLOWED");
  for (const domain of [
    "tanpony.com",
    "ripelane.com",
    "ooynib.com",
    "bwmyga.com",
    "gmeenramy.com",
    "matzava.com",
  ]) {
    const response = await signIn(`new@${domain}`);
    assert.equal(response.status, 400, domain);
    assert.equal((await response.json()).code, "DISPOSABLE_EMAIL_NOT_ALLOWED", domain);
  }
  assert.equal(database.user.length, 1);
  const existing = await signIn("existing@ruutukf.com");
  assert.equal(existing.status, 200);
  assert.equal((await existing.json()).user.id, "existing");
  assert.equal(database.user.length, 1);
  const normal = await signIn("new@gmail.com");
  assert.equal(normal.status, 200);
  assert.equal((await normal.json()).user.email, "new@gmail.com");
  assert.equal(database.user.length, 2);
});
