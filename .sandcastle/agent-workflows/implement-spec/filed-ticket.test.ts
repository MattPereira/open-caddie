import { describe, expect, it } from "vitest";
import { filedTicket } from "./filed-ticket";

const ticket = {
  position: 2,
  title: "Show the score",
  body: "## What\n\nA slice.",
  depends_on: [1],
};

describe("filedTicket", () => {
  it("queues a ticket the factory can build, with its body as written", () => {
    expect(filedTicket({ ...ticket, hand_over: null })).toEqual({
      ...ticket,
      label: "agent:queued",
    });
  });

  it("files a ticket that hits a Remote AFK limit for the Chief of Staff, reason first", () => {
    const hand_over = {
      kind: "remote-afk-limit" as const,
      reason: "edits `.github/`.",
    };
    expect(filedTicket({ ...ticket, hand_over })).toEqual({
      ...ticket,
      label: "ready-for-agent",
      body: "**Not Remote AFK:** edits `.github/`.\n\n## What\n\nA slice.",
    });
  });

  it("files a breaking schema change for the human, naming the change first", () => {
    const hand_over = {
      kind: "breaking-schema-change" as const,
      reason: "drops `matches.notes`.",
    };
    expect(filedTicket({ ...ticket, hand_over })).toEqual({
      ...ticket,
      label: "ready-for-human",
      body: "**Breaking schema change:** drops `matches.notes`.\n\n## What\n\nA slice.",
    });
  });
});
