#!/usr/bin/env node
// Prints one line per Survived/NoCoverage mutant in a Stryker JSON report,
// keyed so a mutant still matches after unrelated lines move:
//   file<TAB>mutator<TAB>original source<TAB>replacement
// Usage: node survivors.mjs <mutation.json> [path prefix]
import { readFileSync } from "node:fs";

const [reportPath, prefix = ""] = process.argv.slice(2);
const report = JSON.parse(readFileSync(reportPath, "utf8"));
const oneLine = (text) => text.replace(/\s+/g, " ").trim();

const rows = [];
for (const [file, { source, mutants }] of Object.entries(report.files)) {
  if (!file.startsWith(prefix)) continue;
  const lines = source.split("\n");
  for (const mutant of mutants) {
    if (mutant.status !== "Survived" && mutant.status !== "NoCoverage") continue;
    // Stryker locations are 1-based lines and 1-based columns.
    const { start, end } = mutant.location;
    const span = lines.slice(start.line - 1, end.line);
    span[span.length - 1] = span[span.length - 1].slice(0, end.column - 1);
    span[0] = span[0].slice(start.column - 1);
    rows.push(
      [file, mutant.mutatorName, oneLine(span.join("\n")), oneLine(mutant.replacement ?? "")].join("\t"),
    );
  }
}
console.log(rows.join("\n"));
