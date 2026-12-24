import { passkeyClient } from "@better-auth/passkey/client";
import { createAuthClient } from "better-auth/client";
import { LIMITED_CODE, LIMITED_MESSAGE } from "./limited";
import type { SignInResult } from "./sign-in-code";

const client = createAuthClient({ plugins: [passkeyClient()] });

const UNSUPPORTED = {
  ok: false,
  error: "This browser can't use passkeys. Try another browser or device.",
} as const;

const TIMED_OUT = "That took too long. Please try again.";

const SIGN_IN_FAILED = "We couldn't sign you in. Please try again.";
const ADD_FAILED = "We couldn't add a passkey. Please try again.";

const SIGN_IN_REFUSALS = new Map<string | undefined, string>([
  [
    "PASSKEY_NOT_FOUND",
    "That passkey no longer works here. Sign in another way.",
  ],
  ["CHALLENGE_NOT_FOUND", TIMED_OUT],
  [LIMITED_CODE, LIMITED_MESSAGE],
]);

const NOTHING_CHOSEN = new Set<string | undefined>([
  "ERROR_CEREMONY_ABORTED",
  "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY",
]);

const NEEDS_SCREEN_LOCK =
  "This device can't hold a passkey yet. Turn on its screen lock, then try again.";

const ALREADY_ADDED = {
  ok: false,
  isAlreadyAdded: true,
  error: "This device already has a passkey for you.",
} as const;

type AddPasskeyResult =
  | { ok: true; isOnThisDevice: boolean }
  | { ok: false; isAlreadyAdded?: boolean; error: string };

const ADD_REFUSALS = new Map<string | undefined, string>([
  [
    "ERROR_AUTHENTICATOR_MISSING_DISCOVERABLE_CREDENTIAL_SUPPORT",
    NEEDS_SCREEN_LOCK,
  ],
  ["ERROR_AUTHENTICATOR_MISSING_USER_VERIFICATION_SUPPORT", NEEDS_SCREEN_LOCK],
  ["CHALLENGE_NOT_FOUND", TIMED_OUT],
]);

type CeremonyError = { status?: number; code?: string };

const codeOf = ({ code }: CeremonyError) => code;

function refusedSignIn(error: CeremonyError) {
  return {
    ok: false,
    error: SIGN_IN_REFUSALS.get(codeOf(error)) ?? SIGN_IN_FAILED,
  } as const;
}

function supportsPasskeys() {
  return typeof PublicKeyCredential === "function";
}

export async function hasBuiltInAuthenticator() {
  return (
    supportsPasskeys() &&
    typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable ===
      "function" &&
    PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
  );
}

async function supportsAutofill() {
  return (
    supportsPasskeys() &&
    typeof PublicKeyCredential.isConditionalMediationAvailable === "function" &&
    PublicKeyCredential.isConditionalMediationAvailable()
  );
}

async function signIn({ autoFill }: { autoFill: boolean }) {
  let isChosen = false;
  try {
    const { error } = await client.signIn.passkey({
      autoFill,
      fetchOptions: {
        onRequest: () => {
          isChosen = true;
        },
      },
    });
    return { isChosen, error };
  } catch {
    return { isChosen, error: {} };
  }
}

export async function signInWithPasskey(): Promise<SignInResult> {
  if (!supportsPasskeys()) return UNSUPPORTED;
  const { isChosen, error } = await signIn({ autoFill: false });
  if (!error) return { ok: true };
  if (!isChosen && NOTHING_CHOSEN.has(codeOf(error))) {
    return {
      ok: false,
      error: "No passkey was used. Try again, or sign in another way.",
    };
  }
  return refusedSignIn(error);
}

export async function signInWithSuggestedPasskey(): Promise<SignInResult | null> {
  if (!(await supportsAutofill())) return null;
  const { isChosen, error } = await signIn({ autoFill: true });
  if (!error) return { ok: true };
  if (!isChosen) return null;
  return refusedSignIn(error);
}

export async function addPasskey(): Promise<AddPasskeyResult> {
  if (!supportsPasskeys()) return UNSUPPORTED;
  try {
    const added = await client.passkey.addPasskey({
      returnWebAuthnResponse: true,
    });
    const { error } = added;
    if (!error) {
      return {
        ok: true,
        isOnThisDevice:
          "webauthn" in added &&
          added.webauthn.response.authenticatorAttachment === "platform",
      };
    }
    if (codeOf(error) === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED") {
      return ALREADY_ADDED;
    }
    if (NOTHING_CHOSEN.has(codeOf(error))) {
      return { ok: false, error: "No passkey was added." };
    }
    return { ok: false, error: ADD_REFUSALS.get(codeOf(error)) ?? ADD_FAILED };
  } catch {
    return { ok: false, error: ADD_FAILED };
  }
}
