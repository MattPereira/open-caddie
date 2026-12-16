const GLOB_CHARACTERS = /[*?[\]()]/g;

export function literalGlob(file: string): string {
  return file.replace(GLOB_CHARACTERS, (character) => `[${character}]`);
}

export function mutatePattern(file: string, range?: string): string {
  const literal = literalGlob(file);
  return range ? `${literal}:${range}` : literal;
}
