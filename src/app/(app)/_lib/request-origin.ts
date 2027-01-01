import { headers } from "next/headers";

export async function getRequestOrigin() {
  const host = (await headers()).get("host");
  if (!host)
    return { ok: false as const, error: "Could not determine the app URL." };
  const protocol = host.startsWith("localhost") ? "http" : "https";
  return { ok: true as const, origin: `${protocol}://${host}` };
}
