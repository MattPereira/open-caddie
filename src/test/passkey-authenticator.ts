import {
  createHash,
  generateKeyPairSync,
  randomBytes,
  sign,
  type KeyObject,
} from "node:crypto";

import { TEST_ORIGIN } from "@/test/browser";

type CborValue = number | string | Buffer | Map<number | string, CborValue>;

const HOLDER_PRESENT = 0x01;
const HOLDER_CHECKED = 0x04;
const BACKUP_ELIGIBLE = 0x08;
const BACKED_UP = 0x10;
const HAS_CREDENTIAL = 0x40;

function cborHead(major: number, length: number) {
  const type = major << 5;
  if (length < 24) return Buffer.from([type | length]);
  if (length < 256) return Buffer.from([type | 24, length]);
  return Buffer.from([type | 25, length >> 8, length & 0xff]);
}

function cbor(value: CborValue): Buffer {
  if (typeof value === "number") {
    return value >= 0 ? cborHead(0, value) : cborHead(1, -1 - value);
  }
  if (typeof value === "string") {
    return Buffer.concat([cborHead(3, value.length), Buffer.from(value)]);
  }
  if (Buffer.isBuffer(value)) {
    return Buffer.concat([cborHead(2, value.length), value]);
  }
  return Buffer.concat([
    cborHead(5, value.size),
    ...[...value].flatMap(([key, entry]) => [cbor(key), cbor(entry)]),
  ]);
}

function sha256(data: string | Buffer) {
  return createHash("sha256").update(data).digest();
}

function coseKey(publicKey: KeyObject) {
  const { x = "", y = "" } = publicKey.export({ format: "jwk" });
  return cbor(
    new Map<number, CborValue>([
      [1, 2],
      [3, -7],
      [-1, 1],
      [-2, Buffer.from(x, "base64url")],
      [-3, Buffer.from(y, "base64url")],
    ]),
  );
}

export type RegistrationOptions = {
  challenge: string;
  rp: { id: string; name?: string };
  // oxlint-disable-next-line local/player-domain-term -- WebAuthn options shape
  user: { name: string };
  excludeCredentials: { id: string }[];
  // oxlint-disable-next-line local/player-domain-term -- WebAuthn options shape
  authenticatorSelection: { residentKey: string; userVerification: string };
};

export type AuthenticationOptions = {
  challenge: string;
  rpId: string;
  // oxlint-disable-next-line local/player-domain-term -- WebAuthn options shape
  userVerification: string;
};

export function createPasskeyAuthenticator({
  origin = TEST_ORIGIN,
  checksHolder = true,
  attachment = "platform",
} = {}) {
  const { publicKey, privateKey } = generateKeyPairSync("ec", {
    namedCurve: "P-256",
  });
  const credentialId = randomBytes(16);
  const id = credentialId.toString("base64url");
  const signCount = Buffer.alloc(4);
  const flags =
    HOLDER_PRESENT |
    BACKUP_ELIGIBLE |
    BACKED_UP |
    (checksHolder ? HOLDER_CHECKED : 0);

  function clientData(type: string, challenge: string) {
    return Buffer.from(
      JSON.stringify({ type, challenge, origin, crossOrigin: false }),
    );
  }

  function register({ challenge, rp }: RegistrationOptions) {
    const authData = Buffer.concat([
      sha256(rp.id),
      Buffer.from([flags | HAS_CREDENTIAL]),
      signCount,
      Buffer.alloc(16),
      Buffer.from([0, credentialId.length]),
      credentialId,
      coseKey(publicKey),
    ]);
    const attestationObject = cbor(
      new Map<string, CborValue>([
        ["fmt", "none"],
        ["attStmt", new Map()],
        ["authData", authData],
      ]),
    );
    return {
      id,
      rawId: id,
      type: "public-key",
      authenticatorAttachment: attachment,
      response: {
        clientDataJSON: clientData("webauthn.create", challenge).toString(
          "base64url",
        ),
        attestationObject: attestationObject.toString("base64url"),
        transports: ["internal", "hybrid"],
      },
    };
  }

  function authenticate({ challenge, rpId }: AuthenticationOptions) {
    const authData = Buffer.concat([
      sha256(rpId),
      Buffer.from([flags]),
      signCount,
    ]);
    const clientDataJSON = clientData("webauthn.get", challenge);
    return {
      id,
      rawId: id,
      type: "public-key",
      authenticatorAttachment: attachment,
      response: {
        clientDataJSON: clientDataJSON.toString("base64url"),
        authenticatorData: authData.toString("base64url"),
        signature: sign(
          "sha256",
          Buffer.concat([authData, sha256(clientDataJSON)]),
          privateKey,
        ).toString("base64url"),
      },
    };
  }

  return {
    id,
    publicKey: coseKey(publicKey).toString("base64"),
    register,
    authenticate,
  };
}

export type PasskeyAuthenticator = ReturnType<
  typeof createPasskeyAuthenticator
>;
