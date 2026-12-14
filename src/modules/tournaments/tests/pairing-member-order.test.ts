import { describe, expect, it } from "vitest";

import { comparePairingMembers } from "@/modules/tournaments";

const member = (
  roundId: number,
  name: {
    firstName?: string | null;
    lastName?: string | null;
    username?: string | null;
  },
) => ({
  roundId,
  email: null,
  firstName: name.firstName ?? null,
  lastName: name.lastName ?? null,
  username: name.username ?? null,
});

describe("Pairing member order", () => {
  it("orders members by the name the board shows", () => {
    const zulu = member(1, { firstName: "Zed", lastName: "Zulu" });
    const alpha = member(2, { firstName: "Amy", lastName: "Alpha" });

    expect([zulu, alpha].sort(comparePairingMembers)).toEqual([alpha, zulu]);
  });

  it("places a member without a first name by the name shown in its place", () => {
    const nameless = member(1, { username: "bogey" });
    const lastOnly = member(2, { firstName: "", lastName: "Able" });
    const carl = member(3, { firstName: "Carl", lastName: "Cole" });

    expect([carl, nameless, lastOnly].sort(comparePairingMembers)).toEqual([
      lastOnly,
      nameless,
      carl,
    ]);
  });

  it("breaks a tie between equal names by Round", () => {
    const later = member(9, { firstName: "Sam", lastName: "Snead" });
    const earlier = member(4, { firstName: "Sam", lastName: "Snead" });

    expect([later, earlier].sort(comparePairingMembers)).toEqual([
      earlier,
      later,
    ]);
  });

  it("collates accented names as English does", () => {
    const zoe = member(1, { firstName: "Zoë", lastName: "Ek" });
    const asa = member(2, { firstName: "Åsa", lastName: "Berg" });

    expect([zoe, asa].sort(comparePairingMembers)).toEqual([asa, zoe]);
  });
});
