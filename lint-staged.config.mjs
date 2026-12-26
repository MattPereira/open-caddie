const quote = (files) => files.map((file) => JSON.stringify(file)).join(" ");

const EDITABLE_CODE = "*.{js,mjs,cjs,ts,tsx}";

const config = {
  [EDITABLE_CODE]: [
    "node scripts/checks/check-file-tokens.mjs",
    "oxlint --fix --no-error-on-unmatched-pattern",
    "oxfmt --no-error-on-unmatched-pattern",
  ],
  [`!(${EDITABLE_CODE})`]: "oxfmt --no-error-on-unmatched-pattern",

  "*": () => "node scripts/checks/check-doc-links.mjs",
  "*.{ts,tsx,mts,cts,js,mjs,cjs,json}": () => [
    "next typegen",
    "node node_modules/typescript-7/bin/tsc --noEmit",
  ],
  "{src/**,scripts/seed/**,scripts/dev/**,e2e/**,.dependency-cruiser.cjs,tsconfig.json}":
    () =>
      "depcruise --output-type err-long --cache --cache-strategy content src scripts/seed scripts/dev e2e",
  "{src/**,.dependency-cruiser*.cjs,scripts/checks/directive-files.cjs,tsconfig.json}":
    () =>
      "depcruise --output-type err-long --config .dependency-cruiser.runtime.cjs src",
  "{src/**,scripts/seed/**,.dependency-cruiser*.cjs,scripts/checks/{directive-files,package-scripts}.cjs,package.json,tsconfig.json}":
    () =>
      "depcruise --output-type err-long --config .dependency-cruiser.seed.cjs scripts/seed",
  "{src/components/features/**,.dependency-cruiser*.cjs,tsconfig.json}": () =>
    "depcruise --output-type err-long --config .dependency-cruiser.features.cjs src/components/features",
  "{src/modules/**,scripts/checks/check-module-tests.mjs}": () =>
    "node scripts/checks/check-module-tests.mjs",
  "{src/modules/*/*.ts,src/db/schema.ts,scripts/checks/*export-collisions.mjs}":
    () => "node scripts/checks/check-export-collisions.mjs",

  "*.{ts,tsx}": (files) =>
    `vitest related --run --project unit --passWithNoTests ${quote(files)}`,
};

export default config;
