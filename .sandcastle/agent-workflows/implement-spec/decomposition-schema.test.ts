import { describe, expect, it } from "vitest";
import { specDecompositionSchema } from "./decomposition-schema";

const ticket = (position: number, depends_on: number[] = []) => ({
  position,
  title: `Ticket ${position}`,
  body: "## What\n\nA slice.\n\n## Done when\n\n- It works.",
  depends_on,
});

const errorsFor = (tickets: unknown[]) =>
  specDecompositionSchema
    .safeParse({ tickets })
    .error?.issues.map(({ path, message }) => ({ path, message })) ?? [];

describe("a spec's queue", () => {
  it("accepts tickets that depend on earlier ones", () => {
    expect(errorsFor([ticket(1), ticket(2), ticket(3, [1, 2])])).toEqual([]);
  });

  it("holds at most 8 tickets", () => {
    const queueOf = (length: number) =>
      Array.from({ length }, (_, index) => ticket(index + 1));

    expect(errorsFor(queueOf(8))).toEqual([]);
    expect(errorsFor(queueOf(9))).toMatchObject([{ path: ["tickets"] }]);
  });

  it.each([
    ["itself", 2],
    ["a later ticket", 3],
    ["a ticket that doesn't exist", 7],
  ])("rejects a ticket that depends on %s", (_, dependency) => {
    expect(
      errorsFor([ticket(1), ticket(2, [1, dependency]), ticket(3)]),
    ).toEqual([
      {
        path: ["tickets", 1, "depends_on", 1],
        message: `Ticket 2 can't depend on ${dependency}: only on a ticket earlier in the queue.`,
      },
    ]);
  });

  it.each([
    ["repeated", [1, 1], "Position 1 should be 2"],
    ["skipped", [1, 3], "Position 3 should be 2"],
  ])("rejects a position that is %s", (_, positions, problem) => {
    expect(errorsFor(positions.map((position) => ticket(position)))).toEqual([
      {
        path: ["tickets", 1, "position"],
        message: `${problem}: count from 1, in order, with no gaps.`,
      },
    ]);
  });
});
