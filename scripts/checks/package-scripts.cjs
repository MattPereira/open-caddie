// @ts-check

/* oxlint-disable typescript/no-require-imports -- CJS, for the depcruise config */
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const SCRIPT_FILE =
  /(?:^|\s)(?:\.\/)?((?:src|scripts|evals)\/[\w./-]+\.(?:ts|mjs))/g;

/** @returns {{ name: string, file: string }[]} */
function packageScriptFiles() {
  /** @type {{ scripts: Record<string, string> }} */
  const { scripts } = JSON.parse(
    readFileSync(join(__dirname, "../../package.json"), "utf8"),
  );
  return Object.entries(scripts).flatMap(([name, command]) =>
    [...command.matchAll(SCRIPT_FILE)].map((match) => ({
      name,
      file: match[1],
    })),
  );
}

module.exports = { packageScriptFiles };
