export const PLATFORM_ADMIN_ROLE = "admin";

const PLAYER_ROLE = "user";

export function roleOf(platformAdmin: boolean) {
  return platformAdmin ? PLATFORM_ADMIN_ROLE : PLAYER_ROLE;
}
