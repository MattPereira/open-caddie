import { required } from "@/lib/required";
import * as players from "../server";

export type EditablePlayer = {
  id: string;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  username?: string | null;
  image?: string | null;
  platformAdmin: boolean;
};

export function newPlayerInput(
  overrides: Partial<players.PlayerCreateInput> = {},
): players.PlayerCreateInput {
  return {
    email: `new-${crypto.randomUUID()}@example.com`,
    firstName: "Ann",
    lastName: "Lee",
    username: "",
    image: "",
    platformAdmin: false,
    ...overrides,
  };
}

export function editOf(
  target: EditablePlayer,
  overrides: Partial<players.PlayerUpdateInput> = {},
): players.PlayerUpdateInput {
  return {
    id: target.id,
    email: target.email ?? "",
    firstName: target.firstName ?? "",
    lastName: target.lastName ?? "",
    username: target.username ?? "",
    image: target.image ?? "",
    platformAdmin: target.platformAdmin,
    ...overrides,
  };
}

export async function storedPlayer(id: string) {
  return required(await players.getPlayerById(id), "stored player");
}
