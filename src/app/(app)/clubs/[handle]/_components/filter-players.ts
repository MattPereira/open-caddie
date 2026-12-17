import { displayName, type NamedPlayer } from "@/modules/players";

export function filterPlayers<T extends NamedPlayer>(
  players: T[],
  query: string,
): T[] {
  if (!query) return players;

  return players.filter((player) =>
    [
      displayName(player),
      player.username ?? "",
      player.firstName ?? "",
      player.lastName ?? "",
    ]
      .join(" ")
      .toLowerCase()
      .includes(query),
  );
}
