import { expect } from "vitest";

import { parseDateOnly } from "@/lib/dates";
import { required } from "@/lib/required";
import type { Fixtures } from "@/test/fixtures";
import {
  answerAvailabilityRequest,
  createAvailabilityRequest,
  getAvailabilityRequest,
} from "../server";

export const TODAY = parseDateOnly("2027-01-05");
export const [SAT_9, SUN_10, SAT_16, SUN_17] = [
  "2027-01-09",
  "2027-01-10",
  "2027-01-16",
  "2027-01-17",
];

export function withAvailabilityFixtures(fixtures: Fixtures) {
  async function clubMember(
    clubId: number,
    firstName: string,
    lastName: string,
  ) {
    const player = await fixtures.player({ firstName, lastName });
    await fixtures.clubMember(clubId, player.id);
    return player;
  }

  async function requestDays(clubId: number, days: string[], today = TODAY) {
    const created = await createAvailabilityRequest(
      await fixtures.admin(),
      { clubId, days },
      today,
    );
    if (!created.ok) throw new Error(created.error);
    return created.id;
  }

  async function answer(
    player: { id: string },
    requestId: number,
    canPlayDays: string[],
    today = TODAY,
  ) {
    expect(
      await answerAvailabilityRequest(
        player.id,
        { requestId, canPlayDays },
        today,
      ),
    ).toEqual({ ok: true });
  }

  async function viewRequest(
    clubId: number,
    requestId: number,
    viewerId: string | null,
    today = TODAY,
  ) {
    return required(
      await getAvailabilityRequest(requestId, { clubId, viewerId, today }),
      "Availability Request",
    );
  }

  return { answer, clubMember, requestDays, viewRequest };
}
