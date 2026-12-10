"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { headers } from "next/headers";
import { signIn } from "@/auth";
import { createSignInLink } from "@/lib/auth/sign-in-link";
import * as players from "@/modules/players/server";
import { PlayerCreateSchema, PlayerUpdateSchema } from "./schema";
import { refreshIfOk } from "../_lib/refresh";

export const createPlayer = players.authedAction(
  PlayerCreateSchema,
  async (actor, values) => {
    const result = await players.createPlayer(actor.id, values);
    if (!result.ok) return result;

    await signIn("resend", {
      email: result.email,
      redirect: false,
      redirectTo: "/",
    });
    refresh();
    return { ok: true as const };
  },
);

export const updatePlayer = players.authedAction(
  PlayerUpdateSchema,
  async (actor, values) =>
    refreshIfOk(await players.updatePlayer(actor.id, values)),
);

export const deletePlayer = players.authedAction(
  z.string().min(1),
  async (actor, id) => refreshIfOk(await players.deletePlayer(actor.id, id)),
);

export const createPlayerSignInLink = players.authedAction(
  z.string().min(1),
  async (actor, id) => {
    const admin = await players.requirePlatformAdmin(
      actor.id,
      "Only Platform Admins can create sign-in links.",
    );
    if (!admin.ok) return admin;

    const headerList = await headers();
    const host = headerList.get("host");
    if (!host) {
      return { ok: false as const, error: "Could not determine the app URL." };
    }
    const protocol = host.startsWith("localhost") ? "http" : "https";

    return createSignInLink({ playerId: id, origin: `${protocol}://${host}` });
  },
);
