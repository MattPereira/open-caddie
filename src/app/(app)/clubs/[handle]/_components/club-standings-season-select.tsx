"use client";

import { useRouter } from "next/navigation";

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAppSearchParams } from "@/lib/search-params/use-app-search-params";

export function ClubStandingsSeasonSelect({
  seasons,
  selectedSeason,
}: {
  seasons: number[];
  selectedSeason: number;
}) {
  const router = useRouter();
  const searchParams = useAppSearchParams();

  function handleSeasonChange(value: string) {
    router.push(searchParams.pathWith({ season: value }));
  }

  return (
    <Select
      value={selectedSeason.toString()}
      onValueChange={handleSeasonChange}
    >
      <SelectTrigger
        aria-label="Select season"
        id="club-standings-season"
        className="min-w-32"
      >
        <SelectValue placeholder="Season" />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {seasons.map((season) => (
            <SelectItem key={season} value={season.toString()}>
              Season {season}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
