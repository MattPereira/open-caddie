import { ordinal } from "@/lib/ordinal";

const DAY_MS = 86_400_000;

export function friendlyDate(date: string, today: string) {
  const days = Math.round((Date.parse(date) - Date.parse(today)) / DAY_MS);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  const options: Intl.DateTimeFormatOptions =
    days > 0 && days < 7
      ? { weekday: "long" }
      : {
          weekday: "short",
          month: "short",
          day: "numeric",
          ...(Math.abs(days) < 180 ? {} : { year: "numeric" }),
        };
  return new Intl.DateTimeFormat("en-US", {
    ...options,
    timeZone: "UTC",
  }).format(new Date(date));
}

export function capitalized(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function roundProgress({
  strokes,
  toPar,
  thru,
}: {
  strokes: number;
  toPar: number;
  thru: number;
}) {
  if (thru === 0) return "No holes scored yet";
  const relative =
    toPar === 0 ? "even" : toPar > 0 ? `+${toPar}` : `−${-toPar}`;
  return `${strokes} strokes, ${relative} thru ${thru}`;
}

type StandingRow = {
  name: string;
  position: number;
  tied: boolean;
  points: number;
  isViewer: boolean;
};

export function standingSummary(rows: StandingRow[]) {
  const mine = rows.find((row) => row.isViewer);
  if (!mine) return "You have no points yet this Season.";
  const place = `${mine.tied ? "Tied " : ""}${ordinal(mine.position)} of ${rows.length}`;
  const above = rows.filter((row) => row.points > mine.points).at(-1);
  if (!above) return `${place}, ${countPoints(mine.points)}`;
  return `${place}, ${countPoints(above.points - mine.points)} behind ${above.name}`;
}

export function rowsAroundViewer<T extends { isViewer: boolean }>(rows: T[]) {
  const index = rows.findIndex((row) => row.isViewer);
  const start = Math.max(0, Math.min(index - 1, rows.length - 3));
  return rows.slice(start, start + 3);
}

function countPoints(points: number) {
  return points === 1 ? "1 point" : `${points} points`;
}
