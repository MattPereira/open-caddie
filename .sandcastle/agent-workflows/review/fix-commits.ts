import type { ReviewFix } from "./review-schema";

export type Commit = { full: string; short: string };

export const pinFixCommits = (
  fixes: ReviewFix[],
  made: Commit[],
): { fixed: ReviewFix[]; unknown: string[] } => {
  const unknown: string[] = [];
  const fixed = fixes.map((fix) => {
    const commit = made.find(({ full }) => full.startsWith(fix.commit));
    if (commit) return { ...fix, commit: commit.short };
    unknown.push(fix.commit);
    return fix;
  });
  return { fixed, unknown };
};
