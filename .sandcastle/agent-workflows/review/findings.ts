import type { ReviewComment, ReviewFix } from "./review-schema";

const HEADINGS = { standards: "## Standards", spec: "## Spec" } as const;

export type Findings = {
  fixed: ReviewFix[];
  posted: ReviewComment[];
  dropped: ReviewComment[];
};

const indent = (text: string): string =>
  text
    .split("\n")
    .map((line) => (line ? `  ${line}` : line))
    .join("\n");

const fixedEntry = (fix: ReviewFix): string =>
  `- **${fix.title}**, in ${fix.commit}: ${fix.rule}`;

const leftEntry = (comment: ReviewComment, inline: boolean): string => {
  const head = `- **${comment.title}**, at \`${comment.path}:${comment.line}\``;
  return inline ? head : `${head}\n\n${indent(comment.body)}`;
};

const list = (label: string, entries: string[]): string[] =>
  entries.length ? [[`**${label}**`, "", ...entries].join("\n")] : [];

export const addFindings = (
  verdict: string,
  { fixed, posted, dropped }: Findings,
): string => {
  const sections = verdict.split(/^(?=## )/m);

  for (const axis of ["standards", "spec"] as const) {
    const ofAxis = (finding: { axis: string }) => finding.axis === axis;
    const fixes = fixed.filter(ofAxis);
    const left = [
      ...posted.filter(ofAxis).map((comment) => leftEntry(comment, true)),
      ...dropped.filter(ofAxis).map((comment) => leftEntry(comment, false)),
    ];
    const lists = [
      ...list("Fixed", fixes.map(fixedEntry)),
      ...list("Left", left),
    ].join("\n\n");
    if (!lists) continue;

    const index = sections.findIndex((section) =>
      section.startsWith(HEADINGS[axis]),
    );
    if (index === -1) {
      sections.push(`\n${HEADINGS[axis]}\n\n${lists}\n`);
      continue;
    }
    sections[index] = `${sections[index].trimEnd()}\n\n${lists}\n\n`;
  }

  return sections.join("").trimEnd() + "\n";
};
