// @ts-check

export const MAX_TOKENS = 5000;
export const BYTES_PER_TOKEN = 4;

export const SOURCE_PATHSPECS = ["*.js", "*.mjs", "*.cjs", "*.ts", "*.tsx"];

const GENERATED_OR_VENDORED = [
  /^src\/components\/ui\//,
  /^\.(agents|claude)\/skills\/impeccable\//,
];

/**
 * @param {string[]} repoRelativeFiles
 * @param {(file: string) => number} bytesOnDisk
 * @returns {{ file: string, tokens: number }[]}
 */
export function oversizedFiles(repoRelativeFiles, bytesOnDisk) {
  return repoRelativeFiles
    .filter(
      (file) => !GENERATED_OR_VENDORED.some((pattern) => pattern.test(file)),
    )
    .map((file) => ({
      file,
      tokens: Math.ceil(bytesOnDisk(file) / BYTES_PER_TOKEN),
    }))
    .filter(({ tokens }) => tokens > MAX_TOKENS);
}
