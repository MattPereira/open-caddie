import { displayName, getInitials } from "@/modules/players";
import {
  hasCountedSkinsRound,
  tournamentSkinsTable,
  type TournamentSkinsCell,
  type TournamentSkinsHoleResult,
  type TournamentSkinsRound,
  type TournamentSkinsRow,
} from "@/modules/tournaments";
import {
  ResponsiveTable,
  TableFrame,
} from "@/components/shared/responsive-table";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

type SkinsTableRound = TournamentSkinsRound & { id: number | string };
type Hole = { hole: number; result: TournamentSkinsHoleResult };
type Row = TournamentSkinsRow<SkinsTableRound>;
type RowGroups = {
  completeRows: Row[];
  incompleteRows: Row[];
  notPlayingRows: Row[];
};

const NINES = [
  { value: "out", label: "Out", start: 0 },
  { value: "in", label: "In", start: 9 },
] as const;

export function SkinsTable({ rounds }: { rounds: SkinsTableRound[] }) {
  if (!hasCountedSkinsRound(rounds)) return null;

  const { holes, rows } = tournamentSkinsTable(rounds);
  const groups: RowGroups = {
    completeRows: rows.filter((row) => row.group === "counted"),
    incompleteRows: rows.filter((row) => row.group === "incomplete"),
    notPlayingRows: rows.filter((row) => row.group === "notPlaying"),
  };

  return (
    <section
      aria-labelledby="skins-heading"
      className="flex min-w-0 flex-col gap-3"
    >
      <div>
        <h3 id="skins-heading" className="text-lg font-medium">
          Skins
        </h3>
        <p className="text-sm text-muted-foreground">
          Unique lowest net score on each hole
        </p>
      </div>

      <ResponsiveTable
        desktop={<SkinsGrid holes={holes} {...groups} nines={[0, 9]} totals />}
        mobile={
          <Tabs defaultValue="totals" className="gap-3">
            <TabsList className="w-full sm:w-fit">
              <TabsTrigger value="totals" className="px-4">
                Totals
              </TabsTrigger>
              {NINES.map((nine) => (
                <TabsTrigger
                  key={nine.value}
                  value={nine.value}
                  className="px-4"
                >
                  {nine.label}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value="totals">
              <SkinsGrid holes={holes} {...groups} nines={[]} totals />
            </TabsContent>
            {NINES.map((nine) => (
              <TabsContent key={nine.value} value={nine.value}>
                <SkinsGrid
                  holes={holes}
                  {...groups}
                  nines={[nine.start]}
                  totals={false}
                />
              </TabsContent>
            ))}
          </Tabs>
        }
      />
    </section>
  );
}

function SkinsGrid({
  holes,
  completeRows,
  incompleteRows,
  notPlayingRows,
  nines,
  totals,
}: RowGroups & {
  holes: Hole[];
  nines: readonly number[];
  totals: boolean;
}) {
  const columnCount = 1 + nines.length * 9 + (totals ? 3 : 0);
  const tiedHoles = new Set(
    holes.filter((hole) => hole.result === "tied").map((hole) => hole.hole),
  );

  return (
    <TableFrame className="w-full">
      <Table className="table-fixed text-sm">
        <colgroup>
          <col className={nines.length === 1 ? "w-[4.5rem]" : "w-32"} />
          {nines.map((start) =>
            holes
              .slice(start, start + 9)
              .map((hole) => <col key={hole.hole} />),
          )}
          {totals ? (
            <>
              <col className="w-11" />
              <col className="w-11" />
              <col className="w-12" />
            </>
          ) : null}
        </colgroup>
        <TableHeader className="bg-muted/50">
          <TableRow className="hover:bg-transparent">
            <TableHead className="sticky left-0 z-10 bg-muted/60 px-2">
              Player
            </TableHead>
            {nines.map((start) =>
              holes
                .slice(start, start + 9)
                .map((hole) => <HoleHead key={hole.hole} hole={hole} />),
            )}
            {totals ? (
              <>
                <TotalHead>Out</TotalHead>
                <TotalHead>In</TotalHead>
                <TotalHead>
                  <abbr title="Total skins" className="no-underline">
                    Tot
                  </abbr>
                </TotalHead>
              </>
            ) : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {completeRows.map((row) => (
            <PlayerRow
              key={row.round.id}
              row={row}
              nines={nines}
              totals={totals}
              tiedHoles={tiedHoles}
            />
          ))}
        </TableBody>
        {[
          { label: "Incomplete rounds · doesn’t count", rows: incompleteRows },
          { label: "Not playing skins", rows: notPlayingRows },
        ].map((group) =>
          group.rows.length > 0 ? (
            <TableBody key={group.label} className="border-t">
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={columnCount}
                  className="bg-muted/30 px-2 py-1.5 text-xs text-muted-foreground"
                >
                  {group.label}
                </TableCell>
              </TableRow>
              {group.rows.map((row) => (
                <PlayerRow
                  key={row.round.id}
                  row={row}
                  nines={nines}
                  totals={totals}
                  tiedHoles={tiedHoles}
                />
              ))}
            </TableBody>
          ) : null,
        )}
        <SkinFooter
          holes={holes}
          rows={completeRows}
          nines={nines}
          totals={totals}
        />
      </Table>
    </TableFrame>
  );
}

function HoleHead({ hole }: { hole: Hole }) {
  return (
    <TableHead
      className={cn(
        "px-0 text-center tabular-nums",
        hole.result === "tied" && "bg-muted/40",
      )}
    >
      {hole.hole}
    </TableHead>
  );
}

function TotalHead({ children }: { children: React.ReactNode }) {
  return (
    <TableHead className="border-l bg-muted/60 px-0 text-center">
      {children}
    </TableHead>
  );
}

function SkinFooter({
  holes,
  rows,
  nines,
  totals,
}: {
  holes: Hole[];
  rows: Row[];
  nines: readonly number[];
  totals: boolean;
}) {
  const winners = new Map(
    rows.flatMap((row) =>
      row.cells
        .filter((cell) => cell.wonSkin)
        .map((cell) => [cell.hole, row.round] as const),
    ),
  );
  const skinsIn = (start: number) =>
    holes.slice(start, start + 9).filter((hole) => hole.result === "won")
      .length;

  return (
    <TableFooter className="bg-muted/30">
      <TableRow className="hover:bg-transparent">
        <TableHead
          scope="row"
          className="sticky left-0 z-10 bg-muted/60 px-2 font-medium"
        >
          Skin
        </TableHead>
        {nines.map((start) =>
          holes.slice(start, start + 9).map((hole) => {
            const winner = winners.get(hole.hole);
            return (
              <TableCell
                key={hole.hole}
                className={cn(
                  "px-0 py-2 text-center text-xs",
                  hole.result === "tied" && "bg-muted/40 text-muted-foreground",
                  hole.result === "skipped" && "text-muted-foreground",
                )}
              >
                {winner ? (
                  <abbr
                    title={displayName(winner)}
                    className="font-medium no-underline"
                  >
                    {getInitials(winner)}
                  </abbr>
                ) : hole.result === "tied" ? (
                  "TIE"
                ) : (
                  <>
                    <span aria-hidden>–</span>
                    <span className="sr-only">
                      no skin, not every round has a score
                    </span>
                  </>
                )}
              </TableCell>
            );
          }),
        )}
        {totals ? (
          <>
            <SkinsCount value={skinsIn(0)} />
            <SkinsCount value={skinsIn(9)} />
            <SkinsCount
              value={holes.filter((hole) => hole.result === "won").length}
              strong
            />
          </>
        ) : null}
      </TableRow>
    </TableFooter>
  );
}

function PlayerRow({
  row,
  nines,
  totals,
  tiedHoles,
}: {
  row: Row;
  nines: readonly number[];
  totals: boolean;
  tiedHoles: ReadonlySet<number>;
}) {
  const counts = row.group === "counted";
  const firstName =
    row.round.firstName ?? row.round.username ?? row.round.lastName ?? "";
  const skinsIn = (start: number) =>
    row.cells.slice(start, start + 9).filter((cell) => cell.wonSkin).length;

  return (
    <TableRow className={cn(!counts && "text-muted-foreground")}>
      <TableCell className="sticky left-0 z-10 bg-card px-2 py-1.5">
        <span
          className={cn(
            "block truncate leading-tight",
            counts && "font-medium",
          )}
        >
          {firstName}
        </span>
        <span className="block text-xs leading-tight text-muted-foreground">
          {getInitials(row.round)}
        </span>
      </TableCell>
      {nines.map((start) =>
        row.cells
          .slice(start, start + 9)
          .map((cell) => (
            <ScoreCell
              key={cell.hole}
              cell={cell}
              counts={counts}
              tied={tiedHoles.has(cell.hole)}
            />
          )),
      )}
      {totals ? (
        <>
          <SkinsCount value={counts ? skinsIn(0) : null} />
          <SkinsCount value={counts ? skinsIn(9) : null} />
          <SkinsCount value={counts ? row.skinsWon : null} strong />
        </>
      ) : null}
    </TableRow>
  );
}

function ScoreCell({
  cell,
  counts,
  tied,
}: {
  cell: TournamentSkinsCell;
  counts: boolean;
  tied: boolean;
}) {
  return (
    <TableCell
      className={cn(
        "px-0 py-1.5 text-center tabular-nums",
        tied && "bg-muted/40",
      )}
    >
      <span
        className={cn(
          "inline-flex size-6 items-center justify-center rounded-full border border-transparent",
          cell.wonSkin && "border-foreground font-medium",
          cell.receivedStroke && "text-red-600 dark:text-red-500",
          !counts && cell.receivedStroke && "opacity-70",
        )}
      >
        {cell.netStrokes ?? "–"}
      </span>
      {cell.netStrokes == null ? (
        <span className="sr-only">no score</span>
      ) : null}
      {cell.receivedStroke ? (
        <span className="sr-only">, received stroke</span>
      ) : null}
      {cell.wonSkin ? <span className="sr-only">, won skin</span> : null}
    </TableCell>
  );
}

function SkinsCount({
  value,
  strong = false,
}: {
  value: number | null;
  strong?: boolean;
}) {
  return (
    <TableCell
      className={cn(
        "border-l bg-muted/20 px-0 py-1.5 text-center tabular-nums",
        strong && "font-medium",
      )}
    >
      {value ?? "–"}
    </TableCell>
  );
}
