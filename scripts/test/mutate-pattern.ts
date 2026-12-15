const GLOB_CHARACTERS = /[*?[\]()]/g;

export function mutatePattern(file: string, range?: string): string {
  const literal = file.replace(
    GLOB_CHARACTERS,
    (character) => `[${character}]`,
  );
  return range ? `${literal}:${range}` : literal;
}
