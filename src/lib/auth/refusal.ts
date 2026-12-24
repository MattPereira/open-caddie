import { APIError } from "better-auth/api";

export type Refusals = ReadonlyMap<string | undefined, string>;

export function refusalOf(error: unknown, refusals: Refusals) {
  return error instanceof APIError ? refusals.get(error.body?.code) : undefined;
}
