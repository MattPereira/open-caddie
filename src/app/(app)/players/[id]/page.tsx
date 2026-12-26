import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";

import { displayName, getInitials } from "@/modules/players";
import { StatTile } from "@/components/generic/stat-tile";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  getCurrentPlayer,
  getEditablePlayer,
  getPlayerById,
  getPlayerStatsById,
  getPlayerRoundsById,
} from "@/modules/players/server";
import { PageContent } from "@/components/layout/page-content";
import { listPasskeys } from "@/lib/auth/passkeys";
import { formatDate } from "@/lib/dates";
import { getPlayerDateOf } from "@/lib/dates/server";
import { PasskeysCard } from "./_components/passkeys-card";
import { PlayerProfileActions } from "./_components/player-profile-actions";
import { PlayerRoundsBrowser } from "./_components/player-rounds-browser";

type PlayerPageProps = {
  params: Promise<{
    id: string;
  }>;
};

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PlayerPageProps): Promise<Metadata> {
  const player = await getPlayerFromParams(params);

  return {
    title: player ? displayName(player) : "Player",
  };
}

export default async function PlayerPage({ params }: PlayerPageProps) {
  const player = await getPlayerFromParams(params);

  if (!player) notFound();

  const [currentPlayer, editablePlayer, stats, rounds] = await Promise.all([
    getCurrentPlayer(),
    getEditablePlayer(player.id),
    getPlayerStatsById(player.id),
    getPlayerRoundsById(player.id),
  ]);
  const name = displayName(player);
  const canManagePlayers = currentPlayer?.platformAdmin ?? false;
  const ownPasskeys =
    currentPlayer?.id === player.id ? await passkeysToShow(player.id) : null;

  return (
    <PageContent>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-1 items-center gap-3">
          <div className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-muted">
            {player.image ? (
              <Image
                src={player.image}
                alt={name}
                fill
                sizes="96px"
                className="object-cover"
                priority
              />
            ) : (
              <div className="flex size-full items-center justify-center text-xl font-medium text-muted-foreground">
                {getInitials(player)}
              </div>
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="truncate text-xl font-medium tracking-normal">
              {name}
            </h2>
          </div>
        </div>

        {editablePlayer ? (
          <PlayerProfileActions
            player={editablePlayer}
            canManagePlayers={canManagePlayers}
            canViewAsPlayer={canManagePlayers && !player.platformAdmin}
          />
        ) : null}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card className="py-3">
          <CardHeader className="px-3">
            <CardTitle>Averages</CardTitle>
          </CardHeader>
          <CardContent className="px-3">
            <div className="grid grid-cols-3 gap-3">
              <StatTile
                label="Strokes"
                value={formatAverage(stats.averageStrokes)}
              />
              <StatTile
                label="Putts"
                value={formatAverage(stats.averagePutts)}
              />
              <StatTile
                label="Greenies"
                value={formatAverage(stats.averageGreeniesPerRound)}
              />
            </div>
          </CardContent>
        </Card>
        {ownPasskeys ? (
          <PasskeysCard playerId={player.id} passkeys={ownPasskeys} />
        ) : null}
      </div>

      <PlayerRoundsBrowser
        rounds={rounds.map((round) => ({
          ...round,
          date: round.date.toISOString().slice(0, 10),
        }))}
      />
    </PageContent>
  );
}

async function getPlayerFromParams(params: PlayerPageProps["params"]) {
  const { id } = await params;

  return getPlayerById(id);
}

async function passkeysToShow(playerId: string) {
  const passkeys = await listPasskeys(playerId);
  return Promise.all(
    passkeys.map(async ({ id, name, addedAt }) => ({
      id,
      name,
      addedOn: formatDate(await getPlayerDateOf(addedAt), "short"),
    })),
  );
}

function formatAverage(value: number | null) {
  return value == null ? "-" : value.toFixed(1);
}
