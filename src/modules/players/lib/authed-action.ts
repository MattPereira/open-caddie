import type { z } from "zod";
import { getSignedInPlayer } from "./reads";

export type SignedInPlayer = NonNullable<
  Awaited<ReturnType<typeof getSignedInPlayer>>
>;

export type ActionRefusal = { ok: false; error: string };

const SIGNED_OUT: ActionRefusal = {
  ok: false,
  error: "You must be signed in.",
};

/**
 * Builds a Server Action whose acting Player comes only from the session, so
 * a route action can't hand a module write a client-supplied id.
 */
export function authedAction<Schema extends z.ZodType, Result>(
  schema: Schema,
  handler: (
    actor: SignedInPlayer,
    input: z.output<Schema>,
  ) => Result | Promise<Result>,
): (values: z.input<Schema>) => Promise<Result | ActionRefusal> {
  return async (values) => {
    const actor = await getSignedInPlayer();
    if (!actor) return SIGNED_OUT;

    const parsed = schema.safeParse(values);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0].message };
    }

    return handler(actor, parsed.data);
  };
}
