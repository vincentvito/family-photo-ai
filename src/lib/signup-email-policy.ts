import { APIError } from "better-auth/api";
import disposableDomains from "disposable-email-domains/index.json";

// Updated with the dependency. Keep confirmed local cases here until upstream
// includes them. No email address is sent to an external lookup service.
const blockedDomains = new Set([
  ...disposableDomains,
  "ruutukf.com",
  "newglen.com",
  "tanpony.com",
  "ripelane.com",
  "ooynib.com",
  "bwmyga.com",
  "gmeenramy.com",
  "matzava.com",
]);

export function isDisposableEmail(email: string): boolean {
  const normalizedEmail = email.trim().toLowerCase();
  let domain = normalizedEmail.slice(normalizedEmail.lastIndexOf("@") + 1);
  while (domain.includes(".")) {
    if (blockedDomains.has(domain)) return true;
    domain = domain.slice(domain.indexOf(".") + 1);
  }
  return false;
}

/** Only attach to user creation: existing users must still be able to sign in. */
export async function checkSignupEmail(user: { email: string }): Promise<void> {
  if (isDisposableEmail(user.email)) {
    throw new APIError("BAD_REQUEST", {
      code: "DISPOSABLE_EMAIL_NOT_ALLOWED",
      message: "Temporary email addresses cannot create an account. Use a permanent email address.",
    });
  }
}
