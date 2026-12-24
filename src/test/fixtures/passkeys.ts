import type { Browser } from "@/test/browser";
import type {
  AuthenticationOptions,
  PasskeyAuthenticator,
  RegistrationOptions,
} from "@/test/passkey-authenticator";

export async function registrationOptions(browser: Browser) {
  const response = await browser.request(
    "/api/auth/passkey/generate-register-options",
  );
  return (await response.json()) as RegistrationOptions;
}

export async function authenticationOptions(browser: Browser) {
  const response = await browser.request(
    "/api/auth/passkey/generate-authenticate-options",
  );
  return (await response.json()) as AuthenticationOptions;
}

export async function addPasskey(
  browser: Browser,
  authenticator: PasskeyAuthenticator,
) {
  return browser.postJson("/api/auth/passkey/verify-registration", {
    response: authenticator.register(await registrationOptions(browser)),
  });
}

export async function signInWithPasskey(
  browser: Browser,
  authenticator: PasskeyAuthenticator,
) {
  return browser.postJson("/api/auth/passkey/verify-authentication", {
    response: authenticator.authenticate(await authenticationOptions(browser)),
  });
}
