import { and, count, eq, ne, sql } from "drizzle-orm";

import { db } from "@/db";
import { players, rounds } from "@/db/schema";
import { pgCode } from "@/lib/pg-errors";
import { SIGNED_OUT_ERROR } from "./authed-action";
import { normalizeEmail } from "./email";
import {
  canEditPlayer,
  hasPlatformAdminRole,
  requirePlatformAdmin,
} from "./platform-admin";
import { PLATFORM_ADMIN_ROLE, roleOf } from "./platform-admin-role";
import { deleteUnusedPlayerPhoto, refusePhotoNotTheirs } from "./player-photo";
import { getPlayerById } from "./reads";
import {
  isDraftUploadFolderName,
  slugify,
  usernameCandidate,
} from "./username";

export type PlayerWriteResult = { ok: true } | { ok: false; error: string };

export type PlayerCreateResult =
  | { ok: true; id: string; email: string }
  | { ok: false; error: string };

export type PlayerCreateInput = {
  email: string;
  firstName: string;
  lastName: string;
  username: string;
  image: string;
  platformAdmin: boolean;
};

export type PlayerUpdateInput = PlayerCreateInput & { id: string };

const IN_USE = "Email or username already in use.";
const RESERVED_USERNAME = "That username is reserved.";
const USERNAME_TAKEN = "That username is already in use.";

export async function createPlayer(
  actingPlayerId: string,
  values: PlayerCreateInput,
): Promise<PlayerCreateResult> {
  const actor = await getPlayerById(actingPlayerId);
  if (!actor) return { ok: false, error: SIGNED_OUT_ERROR };
  if (values.platformAdmin && !actor.platformAdmin) {
    return {
      ok: false,
      error: "Only Platform Admins can add Platform Admins.",
    };
  }

  const fields = normalize(values);
  const refused =
    (await refusePhotoNotTheirs(actingPlayerId, fields.image)) ??
    (await refuseIfTaken(fields, { numberTakenUsername: true }));
  if (refused) return refused;
  const username = await firstFreeUsername(fields.username);
  if (!username.ok) return username;

  let id: string;
  try {
    [{ id }] = await db
      .insert(players)
      .values({
        ...fields,
        username: username.value,
        role: roleOf(values.platformAdmin),
      })
      .returning({ id: players.id });
  } catch (e) {
    if (pgCode(e) === "23505") return { ok: false, error: IN_USE };
    throw e;
  }

  return { ok: true, id, email: fields.email };
}

export type FirstPlatformAdminInput = {
  email: string;
  firstName: string;
  lastName: string;
};

/** @internal See `server.ts`. */
export async function createFirstPlatformAdmin(
  values: FirstPlatformAdminInput,
): Promise<PlayerCreateResult> {
  const fields = normalize({
    ...values,
    username: "",
    image: "",
  });
  const refused = await refuseIfTaken(fields);
  if (refused) return refused;
  const created = await db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext('first-platform-admin'))`,
    );
    const [existing] = await tx
      .select({ id: players.id })
      .from(players)
      .where(eq(players.role, PLATFORM_ADMIN_ROLE))
      .limit(1);
    if (existing) return null;
    const [{ id }] = await tx
      .insert(players)
      .values({ ...fields, role: PLATFORM_ADMIN_ROLE })
      .returning({ id: players.id });
    return id;
  });
  if (!created) {
    return { ok: false, error: "A Platform Admin already exists." };
  }

  return { ok: true, id: created, email: fields.email };
}

export async function updatePlayer(
  actingPlayerId: string,
  values: PlayerUpdateInput,
): Promise<PlayerWriteResult> {
  const { id } = values;
  const canManagePlayers = await hasPlatformAdminRole(actingPlayerId);
  const actor = { id: actingPlayerId, platformAdmin: canManagePlayers };
  if (!canEditPlayer(actor, id)) {
    return { ok: false, error: "You can only edit your own profile." };
  }

  const [current] = await db
    .select({ email: players.email, image: players.image })
    .from(players)
    .where(eq(players.id, id))
    .limit(1);
  if (!current) return { ok: false, error: "Player not found." };

  const fields = normalize(values);
  const emailChanged = current.email?.toLowerCase() !== fields.email;
  const photoChanged = current.image !== fields.image;
  const refused =
    (photoChanged
      ? await refusePhotoNotTheirs(actingPlayerId, fields.image)
      : null) ??
    (await refuseIfTaken(fields, {
      excludeId: id,
      checkEmail: emailChanged,
    }));
  if (refused) return refused;

  try {
    await db
      .update(players)
      .set({
        ...fields,
        ...(canManagePlayers ? { role: roleOf(values.platformAdmin) } : {}),
        ...(emailChanged ? { isEmailVerified: false } : {}),
      })
      .where(eq(players.id, id));
  } catch (e) {
    if (pgCode(e) === "23505") return { ok: false, error: IN_USE };
    throw e;
  }

  if (photoChanged) await deleteUnusedPlayerPhoto(current.image);

  return { ok: true };
}

export async function deletePlayer(
  actingPlayerId: string,
  id: string,
): Promise<PlayerWriteResult> {
  const admin = await requirePlatformAdmin(
    actingPlayerId,
    "Only Platform Admins can delete Players.",
  );
  if (!admin.ok) return admin;

  if (actingPlayerId === id) {
    return { ok: false, error: "You cannot delete your own account." };
  }

  const [{ value: roundCount }] = await db
    .select({ value: count() })
    .from(rounds)
    .where(eq(rounds.playerId, id));

  if (roundCount > 0) {
    return {
      ok: false,
      error: `Cannot delete: player has ${roundCount} round(s).`,
    };
  }

  await db.delete(players).where(eq(players.id, id));
  return { ok: true };
}

export type OnboardingResult =
  | { ok: true; username: string }
  | { ok: false; error: string };

const MAX_USERNAME_ATTEMPTS = 10;

export async function completeOnboarding(
  playerId: string,
  { firstName, lastName }: { firstName: string; lastName: string },
): Promise<OnboardingResult> {
  const base = slugify(firstName, lastName);
  const name = `${firstName} ${lastName}`;

  for (let attempt = 0; attempt < MAX_USERNAME_ATTEMPTS; attempt++) {
    const username = usernameCandidate(base, attempt);
    try {
      await db
        .update(players)
        .set({ username, firstName, lastName, name })
        .where(eq(players.id, playerId));
      return { ok: true, username };
    } catch (e) {
      if (pgCode(e) !== "23505") throw e;
    }
  }

  return {
    ok: false,
    error:
      "Couldn't generate a unique handle from your name. Try a slight variation.",
  };
}

function normalize(values: Omit<PlayerCreateInput, "platformAdmin">) {
  const firstName = emptyToNull(values.firstName);
  const lastName = emptyToNull(values.lastName);
  const full = [firstName, lastName].filter(Boolean).join(" ");
  return {
    email: normalizeEmail(values.email),
    firstName,
    lastName,
    username: emptyToNull(values.username),
    image: emptyToNull(values.image),
    name: full || null,
  };
}

function emptyToNull(s: string) {
  const t = s.trim();
  return t.length > 0 ? t : null;
}

async function isUsernameTaken(
  username: string,
  excludeId?: string,
): Promise<boolean> {
  const [taken] = await db
    .select({ id: players.id })
    .from(players)
    .where(
      excludeId
        ? and(eq(players.username, username), ne(players.id, excludeId))
        : eq(players.username, username),
    )
    .limit(1);
  return taken !== undefined;
}

async function firstFreeUsername(
  base: string | null,
): Promise<{ ok: true; value: string | null } | { ok: false; error: string }> {
  if (!base) return { ok: true, value: null };
  for (let attempt = 0; attempt < MAX_USERNAME_ATTEMPTS; attempt++) {
    const username = usernameCandidate(base, attempt);
    if (!(await isUsernameTaken(username)))
      return { ok: true, value: username };
  }
  return { ok: false, error: USERNAME_TAKEN };
}

async function refuseIfTaken(
  fields: ReturnType<typeof normalize>,
  {
    excludeId,
    checkEmail = true,
    numberTakenUsername = false,
  }: {
    excludeId?: string;
    checkEmail?: boolean;
    numberTakenUsername?: boolean;
  } = {},
): Promise<{ ok: false; error: string } | null> {
  if (checkEmail) {
    const [taken] = await db
      .select({ id: players.id })
      .from(players)
      .where(sql`lower(${players.email}) = ${fields.email}`)
      .limit(1);
    if (taken) return { ok: false, error: "That email is already in use." };
  }

  if (isDraftUploadFolderName(fields.username)) {
    return { ok: false, error: RESERVED_USERNAME };
  }

  if (
    !numberTakenUsername &&
    fields.username &&
    (await isUsernameTaken(fields.username, excludeId))
  ) {
    return { ok: false, error: USERNAME_TAKEN };
  }

  return null;
}
