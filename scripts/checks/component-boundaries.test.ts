import { beforeAll, describe, expect, it } from "vitest";
import { cruiseFixtures, type Violation } from "./cruise-fixtures";

const LEAF = "export const leaf = 1;\n";

const imports = (path: string) =>
  `import { leaf } from "@/${path}";\nexport const value = leaf;\n`;

const FIXTURES = {
  "src/components/ui/button.tsx": LEAF,
  "src/components/shared/tile.tsx": LEAF,
  "src/components/domain/card.tsx": LEAF,
  "src/components/features/scores/table.tsx": LEAF,
  "src/components/layout/sidebar.tsx": LEAF,
  "src/app/fonts.ts": LEAF,
  "src/app/login/actions.ts": LEAF,
  "src/app/(app)/rounds/actions.ts": LEAF,
  "src/app/(app)/rounds/schema.ts": LEAF,
  "src/app/(app)/rounds/transactions.ts": LEAF,
  "src/app/_components/marker.tsx": LEAF,
  "src/app/(app)/_components/home.tsx": LEAF,
  "src/app/(app)/clubs/_components/form.tsx": LEAF,
  "src/app/(app)/clubs/[handle]/_components/row.tsx": LEAF,
  "src/app/login/_components/form.tsx": LEAF,

  "src/components/ui/up.tsx": imports("components/shared/tile"),
  "src/components/icons/up.tsx": imports("components/domain/card"),
  "src/components/shared/up.tsx": imports("components/domain/card"),
  "src/components/domain/up.tsx": imports("components/features/scores/table"),
  "src/components/features/up.tsx": imports("components/layout/sidebar"),
  "src/components/layout/down.tsx": imports("components/features/scores/table"),
  "src/components/features/down.tsx": imports("components/domain/card"),
  "src/components/domain/down.tsx": imports("components/ui/button"),

  "src/components/features/route-file.tsx": imports("app/fonts"),
  "src/components/features/route-component.tsx": imports(
    "app/login/_components/form",
  ),
  "src/components/features/action.tsx": imports("app/(app)/rounds/actions"),
  "src/components/layout/schema.tsx": imports("app/(app)/rounds/schema"),
  "src/components/domain/action.tsx": imports("app/login/actions"),
  "src/components/domain/route-file.tsx": imports(
    "app/(app)/rounds/transactions",
  ),

  "src/app/(app)/clubs/[handle]/page.tsx": imports(
    "app/(app)/clubs/_components/form",
  ),
  "src/app/(app)/clubs/page.tsx": imports(
    "app/(app)/clubs/[handle]/_components/row",
  ),
  "src/app/(app)/rounds/page.tsx": imports("app/(app)/clubs/_components/form"),
  "src/app/(app)/rounds/new/page.tsx": imports("app/(app)/_components/home"),
  "src/app/login/page.tsx": imports("app/login/_components/form"),
  "src/app/login/other.tsx": imports("app/_components/marker"),
  "src/app/(app)/page.tsx": imports("app/(app)/_components/home"),
  "src/app/(app)/layout.tsx": imports("app/(app)/clubs/_components/form"),
  "src/app/(app)/_components/card.tsx": imports(
    "app/(app)/clubs/_components/form",
  ),
  "src/app/layout.tsx": imports("app/_components/marker"),
  "src/app/(app)/loading.tsx": imports("app/_components/marker"),
  "src/app/og.tsx": imports("app/(app)/_components/home"),
};

let violations: Violation[];

beforeAll(async () => {
  violations = await cruiseFixtures({
    config: ".dependency-cruiser.cjs",
    configFiles: [],
    fixtures: FIXTURES,
    targets: ["src"],
  });
}, 60_000);

const rulesBrokenBy = (path: string) =>
  violations.filter((v) => v.from === path).map((v) => v.rule.name);

describe("component boundaries", () => {
  it.each<[keyof typeof FIXTURES, string]>([
    ["src/components/ui/up.tsx", "components-import-downward-ui-icons"],
    ["src/components/icons/up.tsx", "components-import-downward-ui-icons"],
    ["src/components/shared/up.tsx", "components-import-downward-shared"],
    ["src/components/domain/up.tsx", "components-import-downward-domain"],
    ["src/components/features/up.tsx", "components-import-downward-features"],
    ["src/components/features/route-file.tsx", "components-below-routes"],
    ["src/components/features/route-component.tsx", "components-below-routes"],
    ["src/components/domain/route-file.tsx", "components-below-routes"],
    [
      "src/components/domain/action.tsx",
      "presentational-components-call-no-actions",
    ],
    ["src/app/(app)/rounds/page.tsx", "route-components-stay-in-section"],
    ["src/app/(app)/rounds/new/page.tsx", "route-components-stay-in-section"],
    ["src/app/login/other.tsx", "route-components-stay-in-section"],
    ["src/app/(app)/layout.tsx", "home-components-stay-at-home"],
    ["src/app/(app)/_components/card.tsx", "home-components-stay-at-home"],
    ["src/app/(app)/loading.tsx", "home-components-stay-at-home"],
    ["src/app/og.tsx", "root-components-stay-at-root"],
  ])("rejects %s with %s", (path, rule) => {
    expect(rulesBrokenBy(path)).toEqual([rule]);
  });

  it.each<keyof typeof FIXTURES>([
    "src/components/layout/down.tsx",
    "src/components/features/down.tsx",
    "src/components/domain/down.tsx",
    "src/components/features/action.tsx",
    "src/components/layout/schema.tsx",
    "src/app/(app)/clubs/[handle]/page.tsx",
    "src/app/(app)/clubs/page.tsx",
    "src/app/login/page.tsx",
    "src/app/(app)/page.tsx",
    "src/app/layout.tsx",
  ])("allows %s", (path) => {
    expect(rulesBrokenBy(path)).toEqual([]);
  });
});
