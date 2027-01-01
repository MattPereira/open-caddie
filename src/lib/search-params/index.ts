export type AppSearchParams = {
  request: string;
  season: string;
  tab: string;
};

export type AppSearchParamName = keyof AppSearchParams;

export type PageSearchParams<Name extends AppSearchParamName> = {
  [K in Name]?: string | string[] | undefined;
};

export function readSearchParam<Name extends AppSearchParamName>(
  params: PageSearchParams<Name>,
  name: Name,
): string | undefined {
  const value = params[name];
  return Array.isArray(value) ? value[0] : value;
}

export function pathWithSearchParams(
  path: string,
  changes: Partial<AppSearchParams>,
  current?: URLSearchParams,
): string {
  const params = new URLSearchParams(current);
  for (const [name, value] of Object.entries(changes)) {
    if (value !== undefined) params.set(name, value);
  }

  const query = params.toString();
  return query ? `${path}?${query}` : path;
}
