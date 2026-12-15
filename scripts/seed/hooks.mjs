const STUBS = {
  "server-only": new URL("./server-only.mjs", import.meta.url).href,
  "next/cache": new URL("./next-cache.mjs", import.meta.url).href,
};

export async function resolve(specifier, context, nextResolve) {
  const stub = STUBS[specifier];
  if (stub) return { url: stub, shortCircuit: true };
  return nextResolve(specifier, context);
}
