import { APIError } from "better-auth/api";
import { LIMITED_CODE, LIMITED_MESSAGE } from "./limited";

export type Refusals = ReadonlyMap<string | undefined, string>;

export const LIMITED_REFUSAL: Refusals = new Map([
  [LIMITED_CODE, LIMITED_MESSAGE],
]);

export function refusalOf(error: unknown, refusals: Refusals) {
  return error instanceof APIError ? refusals.get(error.body?.code) : undefined;
}
