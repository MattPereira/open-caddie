import { z } from "zod/v4";

export const specDecompositionSchema = z
  .strictObject({
    tickets: z
      .array(
        z.strictObject({
          position: z
            .number()
            .int()
            .min(1)
            .describe(
              "The ticket's place in the queue: 1 for the first, then 2, with no gaps.",
            ),
          title: z
            .string()
            .max(100)
            .describe(
              "The issue title. Say what the ticket delivers, not which layer it edits.",
            ),
          body: z
            .string()
            .describe(
              "The ticket. Markdown, with a `## What` and a `## Done when` — the second is what the review workflow checks the pull request against, so it has to be checkable from a diff.",
            ),
          depends_on: z
            .array(z.number().int().min(1))
            .describe(
              "Positions that must be finished first, all earlier in the queue than this one. Empty means it can be built the moment the queue opens, at the same time as the others that are empty.",
            ),
          hand_over: z
            .strictObject({
              kind: z
                .enum(["remote-afk-limit", "breaking-schema-change"])
                .describe(
                  "`breaking-schema-change` when the ticket holds one, even if it also hits a Remote AFK limit.",
                ),
              reason: z
                .string()
                .regex(/^\S.*$/, "Give the reason on one line.")
                .describe(
                  'One line, put at the top of the ticket: the limit it hits and why, e.g. "edits `.github/`, to run the new check in CI.", or the breaking change, e.g. "drops `matches.notes`."',
                ),
            })
            .nullable()
            .describe(
              "Why the factory can't build this ticket. Null when it can.",
            ),
        }),
      )
      .min(1)
      .max(8)
      .describe(
        "The queue, in build order. At most 8 tickets: a spec that needs more is really two specs.",
      )
      .superRefine((tickets, ctx) => {
        tickets.forEach(({ position, depends_on }, index) => {
          if (position !== index + 1) {
            ctx.addIssue({
              code: "custom",
              path: [index, "position"],
              message: `Position ${position} should be ${index + 1}: count from 1, in order, with no gaps.`,
            });
          }
          depends_on.forEach((dependency, dependencyIndex) => {
            if (dependency >= position) {
              ctx.addIssue({
                code: "custom",
                path: [index, "depends_on", dependencyIndex],
                message: `Ticket ${position} can't depend on ${dependency}: only on a ticket earlier in the queue.`,
              });
            }
          });
        });
      }),
  })
  .describe("The spec, cut into an ordered queue of tickets.");

export type QueuedTicket = z.infer<
  typeof specDecompositionSchema
>["tickets"][number];
