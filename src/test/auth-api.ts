import { auth } from "@/lib/auth/better-auth";

export function serverCall(path: string) {
  const endpoint = Object.values(auth.api).find((api) => api.path === path);
  if (!endpoint) throw new Error(`auth.api has no endpoint at ${path}`);
  return endpoint as unknown as (input: object) => Promise<unknown>;
}
