// @ts-check
/* oxlint-disable typescript/no-require-imports -- CJS config file */
const base = require("./.dependency-cruiser.cjs");

const FEATURES = "src/components/features";

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "feature-subjects-no-cycles",
      comment:
        "Subject folders in src/components/features may import each other, but never in a circle, type-only imports included (src/components/README.md). Move the piece both subjects need into the subject it is about, or into src/components/generic if it doesn't know Open Caddie.",
      severity: "error",
      scope: "folder",
      from: { path: `^${FEATURES}/([^/]+)` },
      to: {
        path: `^${FEATURES}/[^/]+`,
        pathNot: `^${FEATURES}/$1(/|$)`,
        circular: true,
      },
    },
  ],
  options: { ...base.options, includeOnly: `^${FEATURES}/` },
};
