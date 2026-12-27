import type { z } from "zod";
import { getCurrentPlayer, getSignedInPlayer } from "./reads";

export type SignedInPlayer = NonNullable<
  Awaited<ReturnType<typeof getSignedInPlayer>>
>;

export type ActionRefusal = { ok: false; error: string };

export type AuthedActionRefusal = {
  reason: "signed-out" | "invalid-input";
  error: string;
};

export type AuthedActionOptions<Refused> = {
  refuse?: (refusal: AuthedActionRefusal) => Refused;
  requireStoredPlayer?: boolean;
};

export const SIGNED_OUT_ERROR = "You must be signed in.";

const refuseAsNotOk = ({ error }: AuthedActionRefusal): ActionRefusal => ({
  ok: false,
  error,
});

type Authed<Input> =
  | { ok: true; actor: SignedInPlayer; input: Input }
  | { ok: false; refusal: AuthedActionRefusal };

async function authenticate<Schema extends z.ZodType>(
  schema: Schema,
  values: unknown,
  requireStoredPlayer: boolean,
): Promise<Authed<z.output<Schema>>> {
  const actor = await getSignedInPlayer();
  if (!actor || (requireStoredPlayer && !(await getCurrentPlayer()))) {
    return {
      ok: false,
      refusal: { reason: "signed-out", error: SIGNED_OUT_ERROR },
    };
  }

  const parsed = schema.safeParse(values);
  if (!parsed.success) {
    return {
      ok: false,
      refusal: {
        reason: "invalid-input",
        error: parsed.error.issues[0].message,
      },
    };
  }

  return { ok: true, actor, input: parsed.data };
}

function refuserFor<Refused>(
  options: AuthedActionOptions<Refused> | undefined,
): (refusal: AuthedActionRefusal) => Refused {
  return (
    options?.refuse ?? (refuseAsNotOk as (r: AuthedActionRefusal) => Refused)
  );
}

export function authedAction<
  Schema extends z.ZodType,
  Result,
  Refused = ActionRefusal,
>(
  schema: Schema,
  handler: (
    actor: SignedInPlayer,
    input: z.output<Schema>,
  ) => Result | Promise<Result>,
  options?: AuthedActionOptions<Refused>,
): (values: z.input<Schema>) => Promise<Result | Refused> {
  const refuse = refuserFor(options);
  return async (values) => {
    const authed = await authenticate(
      schema,
      values,
      options?.requireStoredPlayer ?? false,
    );
    if (!authed.ok) return refuse(authed.refusal);
    return handler(authed.actor, authed.input);
  };
}

export function authedFormAction<
  Schema extends z.ZodType,
  State,
  Refused = ActionRefusal,
>(
  boundSchema: Schema,
  handler: (
    actor: SignedInPlayer,
    bound: z.output<Schema>,
    formData: FormData,
  ) => State | Promise<State>,
  options?: AuthedActionOptions<Refused>,
): (
  bound: z.input<Schema>,
  previousState: State,
  formData: FormData,
) => Promise<State | Refused> {
  const refuse = refuserFor(options);
  return async (bound, _previousState, formData) => {
    const authed = await authenticate(
      boundSchema,
      bound,
      options?.requireStoredPlayer ?? false,
    );
    if (!authed.ok) return refuse(authed.refusal);
    return handler(authed.actor, authed.input, formData);
  };
}
