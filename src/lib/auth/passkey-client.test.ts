// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest";

const { fetchMock } = vi.hoisted(() => {
  const fetchMock = vi.fn();
  globalThis.fetch = fetchMock;
  return { fetchMock };
});

import {
  addPasskey,
  hasBuiltInAuthenticator,
  signInWithPasskey,
  signInWithSuggestedPasskey,
} from "./passkey-client";

const SIGN_IN_OPTIONS = "/api/auth/passkey/generate-authenticate-options";
const SIGN_IN = "/api/auth/passkey/verify-authentication";
const ADD_OPTIONS = "/api/auth/passkey/generate-register-options";
const ADD = "/api/auth/passkey/verify-registration";

const credentials = { get: vi.fn(), create: vi.fn() };
const isConditionalMediationAvailable = vi.fn();

type Answer = { status?: number; body?: object } | Error;
const REGISTRATION = {
  challenge: "AAAA",
  rp: { id: "localhost", name: "Open Caddie" },
  user: { id: "AAAA", name: "pat@example.com", displayName: "Pat" },
  pubKeyCredParams: [{ alg: -7, type: "public-key" }],
};
let answers: Record<string, Answer>;

function bytes(...values: number[]) {
  return new Uint8Array(values).buffer;
}

function requestedPaths() {
  return fetchMock.mock.calls.map(([url]) => new URL(String(url)).pathname);
}

function named(name: string) {
  return Object.assign(new Error("from the browser"), { name });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  document.body.innerHTML = '<input autocomplete="email webauthn">';
  answers = {
    [SIGN_IN_OPTIONS]: { body: { challenge: "AAAA", rpId: "localhost" } },
    [SIGN_IN]: { body: { session: {}, user: {} } },
    [ADD_OPTIONS]: { body: REGISTRATION },
    [ADD]: { body: { id: "passkey-id" } },
  };
  fetchMock.mockImplementation(async (url: string | URL) => {
    const answer = answers[new URL(String(url)).pathname];
    if (answer instanceof Error) throw answer;
    return Response.json(answer.body ?? {}, { status: answer.status ?? 200 });
  });
  isConditionalMediationAvailable.mockResolvedValue(true);
  vi.stubGlobal(
    "PublicKeyCredential",
    Object.assign(function PublicKeyCredential() {}, {
      isConditionalMediationAvailable,
    }),
  );
  Object.defineProperty(navigator, "credentials", {
    configurable: true,
    value: credentials,
  });
  credentials.get.mockResolvedValue({
    id: "AQ",
    rawId: bytes(1),
    type: "public-key",
    response: {
      authenticatorData: bytes(1),
      clientDataJSON: bytes(1),
      signature: bytes(1),
    },
    getClientExtensionResults: () => ({}),
  });
  credentials.create.mockResolvedValue({
    id: "AQ",
    rawId: bytes(1),
    type: "public-key",
    response: { attestationObject: bytes(1), clientDataJSON: bytes(1) },
    getClientExtensionResults: () => ({}),
  });
});

const REFUSED_SIGN_INS = [
  {
    refusal: "a passkey that was removed",
    answer: { status: 401, body: { code: "PASSKEY_NOT_FOUND" } },
    error: "That passkey no longer works here. Sign in another way.",
  },
  {
    refusal: "an answer that came too late",
    answer: { status: 400, body: { code: "CHALLENGE_NOT_FOUND" } },
    error: "That took too long. Please try again.",
  },
  {
    refusal: "one try too many",
    answer: { status: 429, body: { code: "TOO_MANY_TRIES" } },
    error: "Too many tries. Wait a few minutes and try again.",
  },
  {
    refusal: "any other refusal",
    answer: { status: 400, body: { code: "AUTHENTICATION_FAILED" } },
    error: "We couldn't sign you in. Please try again.",
  },
  {
    refusal: "a dropped connection",
    answer: new TypeError("Failed to fetch"),
    error: "We couldn't sign you in. Please try again.",
  },
];

describe("signInWithPasskey", () => {
  it("asks the browser for a passkey and sends its answer", async () => {
    expect(await signInWithPasskey()).toEqual({ ok: true });

    expect(requestedPaths()).toEqual([SIGN_IN_OPTIONS, SIGN_IN]);
    expect(credentials.get.mock.calls[0][0].mediation).toBeUndefined();
  });

  it.each(REFUSED_SIGN_INS)("explains $refusal", async ({ answer, error }) => {
    answers[SIGN_IN] = answer;

    expect(await signInWithPasskey()).toEqual({ ok: false, error });
  });

  it.each(["NotAllowedError", "AbortError"])(
    "says no passkey was used when the browser stops with %s",
    async (name) => {
      credentials.get.mockRejectedValue(named(name));

      expect(await signInWithPasskey()).toEqual({
        ok: false,
        error: "No passkey was used. Try again, or sign in another way.",
      });
      expect(requestedPaths()).toEqual([SIGN_IN_OPTIONS]);
    },
  );

  it.each([
    { failure: "refused", answer: { status: 500 } },
    { failure: "unreachable", answer: new TypeError("Failed to fetch") },
  ])(
    "says the sign-in failed when its challenge is $failure",
    async ({ answer }) => {
      answers[SIGN_IN_OPTIONS] = answer;

      expect(await signInWithPasskey()).toEqual({
        ok: false,
        error: "We couldn't sign you in. Please try again.",
      });
      expect(credentials.get).not.toHaveBeenCalled();
    },
  );

  it("says so when the browser has no passkeys", async () => {
    vi.stubGlobal("PublicKeyCredential", undefined);

    expect(await signInWithPasskey()).toEqual({
      ok: false,
      error: "This browser can't use passkeys. Try another browser or device.",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("signInWithSuggestedPasskey", () => {
  it("offers passkeys in the email field's suggestions", async () => {
    expect(await signInWithSuggestedPasskey()).toEqual({ ok: true });

    expect(credentials.get.mock.calls[0][0].mediation).toBe("conditional");
  });

  it.each(REFUSED_SIGN_INS)("explains $refusal", async ({ answer, error }) => {
    answers[SIGN_IN] = answer;

    expect(await signInWithSuggestedPasskey()).toEqual({ ok: false, error });
  });

  it("says nothing when no suggestion is picked", async () => {
    credentials.get.mockRejectedValue(named("AbortError"));

    expect(await signInWithSuggestedPasskey()).toBeNull();
  });

  it.each([{ status: 500 }, new TypeError("Failed to fetch")])(
    "says nothing when it can't start",
    async (answer) => {
      answers[SIGN_IN_OPTIONS] = answer;

      expect(await signInWithSuggestedPasskey()).toBeNull();
    },
  );

  it.each([
    {
      browser: "no passkeys",
      stub: () => vi.stubGlobal("PublicKeyCredential", undefined),
    },
    {
      browser: "no way to ask about suggestions",
      stub: () => vi.stubGlobal("PublicKeyCredential", function () {}),
    },
    {
      browser: "no passkey suggestions",
      stub: () => isConditionalMediationAvailable.mockResolvedValue(false),
    },
  ])("asks the server nothing in a browser with $browser", async ({ stub }) => {
    stub();

    expect(await signInWithSuggestedPasskey()).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("addPasskey", () => {
  it("has the browser make a passkey and sends it", async () => {
    expect(await addPasskey()).toMatchObject({ ok: true });

    expect(requestedPaths()).toEqual([ADD_OPTIONS, ADD]);
  });

  it.each([
    { authenticatorAttachment: "platform", isOnThisDevice: true },
    { authenticatorAttachment: "cross-platform", isOnThisDevice: false },
    { authenticatorAttachment: undefined, isOnThisDevice: false },
  ])(
    "tells whether this device holds it: $authenticatorAttachment",
    async ({ authenticatorAttachment, isOnThisDevice }) => {
      const made = await credentials.create();
      credentials.create.mockResolvedValue({
        ...made,
        authenticatorAttachment,
      });

      expect(await addPasskey()).toEqual({ ok: true, isOnThisDevice });
    },
  );

  it("tells when this device already has one", async () => {
    credentials.create.mockRejectedValue(named("InvalidStateError"));

    expect(await addPasskey()).toEqual({
      ok: false,
      isAlreadyAdded: true,
      error: "This device already has a passkey for you.",
    });
  });

  it.each([
    { name: "NotAllowedError", error: "No passkey was added." },
    { name: "AbortError", error: "No passkey was added." },
    {
      name: "UnknownError",
      error: "We couldn't add a passkey. Please try again.",
    },
  ])("explains the browser's $name", async ({ name, error }) => {
    credentials.create.mockRejectedValue(named(name));

    expect(await addPasskey()).toEqual({ ok: false, error });
  });

  it.each([{ requireResidentKey: true }, { userVerification: "required" }])(
    "asks for a screen lock when the device can't meet %j",
    async (authenticatorSelection) => {
      answers[ADD_OPTIONS] = {
        body: { ...REGISTRATION, authenticatorSelection },
      };
      credentials.create.mockRejectedValue(named("ConstraintError"));

      expect(await addPasskey()).toEqual({
        ok: false,
        error:
          "This device can't hold a passkey yet. Turn on its screen lock, then try again.",
      });
    },
  );

  it.each([
    {
      refusal: "an answer that came too late",
      answer: { status: 400, body: { code: "CHALLENGE_NOT_FOUND" } },
      error: "That took too long. Please try again.",
    },
    {
      refusal: "a refusal with no code",
      answer: { status: 500 },
      error: "We couldn't add a passkey. Please try again.",
    },
  ])("explains $refusal", async ({ answer, error }) => {
    answers[ADD] = answer;

    expect(await addPasskey()).toEqual({ ok: false, error });
  });

  it("says adding failed when the server can't be reached", async () => {
    answers[ADD_OPTIONS] = new TypeError("Failed to fetch");

    expect(await addPasskey()).toEqual({
      ok: false,
      error: "We couldn't add a passkey. Please try again.",
    });
  });

  it("says so when the browser has no passkeys", async () => {
    vi.stubGlobal("PublicKeyCredential", undefined);

    expect(await addPasskey()).toEqual({
      ok: false,
      error: "This browser can't use passkeys. Try another browser or device.",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("hasBuiltInAuthenticator", () => {
  it.each([true, false])(
    "passes on the browser's answer: %s",
    async (answer) => {
      vi.stubGlobal(
        "PublicKeyCredential",
        Object.assign(function PublicKeyCredential() {}, {
          isUserVerifyingPlatformAuthenticatorAvailable: async () => answer,
        }),
      );

      expect(await hasBuiltInAuthenticator()).toBe(answer);
    },
  );

  it.each([undefined, function PublicKeyCredential() {}])(
    "is false in a browser that can't say",
    async (credential) => {
      vi.stubGlobal("PublicKeyCredential", credential);

      expect(await hasBuiltInAuthenticator()).toBe(false);
    },
  );
});
