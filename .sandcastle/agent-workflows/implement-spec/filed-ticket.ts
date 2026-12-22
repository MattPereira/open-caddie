import type { QueuedTicket } from "./decomposition-schema";

const HANDED_OVER = {
  "remote-afk-limit": { label: "ready-for-agent", line: "Not Remote AFK" },
  "breaking-schema-change": {
    label: "ready-for-human",
    line: "Breaking schema change",
  },
};

export function filedTicket({ hand_over, ...ticket }: QueuedTicket) {
  if (hand_over === null) return { ...ticket, label: "agent:queued" };
  const { label, line } = HANDED_OVER[hand_over.kind];
  return {
    ...ticket,
    label,
    body: `**${line}:** ${hand_over.reason}\n\n${ticket.body}`,
  };
}
