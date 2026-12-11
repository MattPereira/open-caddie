import { useWatch, type Control } from "react-hook-form";

import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { HOLE_COUNT } from "@/modules/courses";
import type { CourseFormValues, TeeFormValues } from "../schema";
import { sumPars, sumYardages, toNumberInputValue } from "./course-form-values";

type ScorecardTableProps = {
  control: Control<CourseFormValues>;
  selectedTeeIndex?: number;
};

export function ScorecardTable({
  control,
  selectedTeeIndex,
}: ScorecardTableProps) {
  const holes = useWatch({
    control,
    name: "holes",
  }) as CourseFormValues["holes"];
  const tees = useWatch({ control, name: "tees" }) as TeeFormValues[];
  const visibleTeeIndexes =
    selectedTeeIndex == null
      ? tees.map((_, index) => index)
      : [selectedTeeIndex];
  const outPar = sumPars(holes, 0, 9);
  const inPar = sumPars(holes, 9, HOLE_COUNT);
  const totalPar = outPar + inPar;
  const teeTotals = tees.map((tee) => ({
    out: sumYardages(tee?.yardages, 0, 9),
    in: sumYardages(tee?.yardages, 9, HOLE_COUNT),
  }));

  const renderHoleRow = (index: number) => {
    const hole = index + 1;
    return (
      <TableRow key={hole}>
        <TableCell className="h-11 px-2 font-medium tabular-nums">
          {hole}
        </TableCell>
        <TableCell className="px-1 py-1 text-center">
          <FormField
            control={control}
            name={`holes.${index}.par`}
            render={({ field }) => (
              <FormItem>
                <FormLabel className="sr-only">Hole {hole} par</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    min={2}
                    max={7}
                    step={1}
                    className="mx-auto h-8 w-14 text-center tabular-nums"
                    {...field}
                    value={toNumberInputValue(field.value)}
                    onChange={(e) =>
                      field.onChange(
                        e.target.value === "" ? "" : Number(e.target.value),
                      )
                    }
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </TableCell>
        <TableCell className="px-1 py-1 text-center">
          <FormField
            control={control}
            name={`holes.${index}.handicap`}
            render={({ field }) => (
              <FormItem>
                <FormLabel className="sr-only">Hole {hole} handicap</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    min={1}
                    max={HOLE_COUNT}
                    step={1}
                    className="mx-auto h-8 w-14 text-center tabular-nums"
                    {...field}
                    value={toNumberInputValue(field.value)}
                    onChange={(e) =>
                      field.onChange(
                        e.target.value === "" ? "" : Number(e.target.value),
                      )
                    }
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </TableCell>
        {visibleTeeIndexes.map((teeIndex) => (
          <TableCell key={teeIndex} className="px-1 py-1 text-center">
            <FormField
              control={control}
              name={`tees.${teeIndex}.yardages.${index}`}
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="sr-only">Hole {hole} yardage</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      step={1}
                      className="mx-auto h-8 w-20 text-center tabular-nums"
                      {...field}
                      value={toNumberInputValue(field.value)}
                      onChange={(e) =>
                        field.onChange(
                          e.target.value === "" ? "" : Number(e.target.value),
                        )
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </TableCell>
        ))}
      </TableRow>
    );
  };

  const totalRow = (
    label: string,
    parTotal: number,
    getTeeTotal: (teeIndex: number) => number,
  ) => (
    <TableRow className="bg-muted/40">
      <TableCell className="h-10 px-2 font-medium">{label}</TableCell>
      <TableCell className="px-1 text-center font-medium tabular-nums">
        {parTotal || ""}
      </TableCell>
      <TableCell />
      {visibleTeeIndexes.map((teeIndex) => {
        const tee = tees[teeIndex];
        return (
          <TableCell
            key={`${tee?.name ?? "tee"}-${teeIndex}-${label}`}
            className="px-1 text-center font-medium tabular-nums"
          >
            {getTeeTotal(teeIndex) || ""}
          </TableCell>
        );
      })}
    </TableRow>
  );

  return (
    <Table className="min-w-max table-fixed">
      <colgroup>
        <col className="w-14" />
        <col className="w-16" />
        <col className="w-16" />
        {visibleTeeIndexes.map((teeIndex) => {
          const tee = tees[teeIndex];
          return (
            <col key={`${tee?.name ?? "tee"}-${teeIndex}`} className="w-28" />
          );
        })}
      </colgroup>
      <TableHeader>
        <TableRow>
          <TableHead className="px-2">Hole</TableHead>
          <TableHead className="px-1 text-center">Par</TableHead>
          <TableHead className="px-1 text-center">Hdcp</TableHead>
          {visibleTeeIndexes.map((teeIndex) => {
            const tee = tees[teeIndex];
            return (
              <TableHead key={teeIndex} className="px-1 text-center">
                <span className="block truncate">
                  {tee?.name?.trim() || `Tee ${teeIndex + 1}`}
                </span>
              </TableHead>
            );
          })}
        </TableRow>
      </TableHeader>
      <TableBody>
        {Array.from({ length: 9 }, (_, i) => renderHoleRow(i))}
        {totalRow("Out", outPar, (teeIndex) => teeTotals[teeIndex].out)}
        {Array.from({ length: 9 }, (_, i) => renderHoleRow(i + 9))}
        {totalRow("In", inPar, (teeIndex) => teeTotals[teeIndex].in)}
        {totalRow(
          "Total",
          totalPar,
          (teeIndex) => teeTotals[teeIndex].out + teeTotals[teeIndex].in,
        )}
      </TableBody>
    </Table>
  );
}
