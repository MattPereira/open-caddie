type Emailable = {
  hasAnswered: boolean;
  isEmailed: boolean;
  hasOptedOut: boolean;
  hasEmail: boolean;
};

export type EmailPlan = ReturnType<typeof planFirstEmails>;

export function needsFirstEmail({
  hasAnswered,
  isEmailed,
}: Pick<Emailable, "hasAnswered" | "isEmailed">) {
  return !hasAnswered && !isEmailed;
}

export function planFirstEmails(players: Emailable[]) {
  const waiting = players.filter(needsFirstEmail);
  const optedIn = waiting.filter((player) => !player.hasOptedOut);
  const toEmailCount = optedIn.filter((player) => player.hasEmail).length;
  return {
    hasEmailedAnyone: players.some((player) => player.isEmailed),
    toEmailCount,
    optedOutCount: waiting.length - optedIn.length,
    noEmailCount: optedIn.length - toEmailCount,
  };
}
