export function testRunLogLine(runId: string) {
  return `[db] Test run ${runId}; cleanup: pnpm test:db:cleanup ${runId}`;
}

export function parseTestRunId(line: string) {
  return /\[db\] Test run ([a-f0-9]{32})/.exec(line)?.[1];
}
