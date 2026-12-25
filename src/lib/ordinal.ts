const ordinalRules = new Intl.PluralRules("en-US", { type: "ordinal" });
const ordinalSuffixes: Partial<Record<Intl.LDMLPluralRule, string>> = {
  one: "st",
  two: "nd",
  few: "rd",
};

export function ordinal(value: number) {
  return `${value}${ordinalSuffixes[ordinalRules.select(value)] ?? "th"}`;
}
