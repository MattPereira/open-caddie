import * as fs from "node:fs";
import * as path from "node:path";
import * as sandcastle from "@ai-hero/sandcastle";
import { environmentPrompt } from "./environment";

export const outputDir = (): string => process.env.OUTPUT_DIR ?? "/tmp";

export const required = (name: string): string => {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing required env var: ${name}`);
    process.exit(1);
  }
  return value;
};

export const writeJson = (filename: string, value: unknown): void => {
  fs.mkdirSync(outputDir(), { recursive: true });
  fs.writeFileSync(
    path.join(outputDir(), filename),
    JSON.stringify(value, null, 2),
  );
};

// Injected into each prompt as {{SCREENSHOTS}}, so the agent never has to
// follow a pointer to find the rules.
export const screenshotRules = (): string =>
  fs.readFileSync("docs/agents/screenshots.md", "utf8");

// Injected as {{ENVIRONMENT}}: the servers and Bug Report snapshots that
// setup-agent started, read from the SERVER_MODE and BUG_REPORTS it exports.
export const environmentRules = (): string => {
  const serverMode = required("SERVER_MODE");
  if (serverMode !== "dev" && serverMode !== "build") {
    console.error(`SERVER_MODE must be dev or build, not '${serverMode}'`);
    process.exit(1);
  }
  const bugReports = (process.env.BUG_REPORTS ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .map(Number);
  if (!bugReports.every(Number.isInteger)) {
    console.error(
      `BUG_REPORTS must be issue numbers, not '${process.env.BUG_REPORTS}'`,
    );
    process.exit(1);
  }
  return environmentPrompt({ serverMode, bugReports });
};

// The one agent every factory workflow runs. It authenticates with a Claude
// subscription. To bill the API instead, pass ANTHROPIC_API_KEY here and in
// the workflow's env in place of CLAUDE_CODE_OAUTH_TOKEN.
//
// Sandcastle runs every agent with its permission checks skipped, so it can
// use any tool. Claude Code also accepts `permissionMode: "auto"` here for
// AI-mediated approvals instead (Claude only; other agents don't offer it).
//
// Claude Code asks the API to omit thinking text by default, which leaves the
// transcript's thinking blocks empty. `--thinking-display summarized` keeps
// them (ADR 0011). Sandcastle has no option for extra flags, so they're
// spliced into the commands it builds. The flag isn't in `claude --help`; the
// `showThinkingSummaries` setting is reported unreliable headless.
const thinkingFlag = ["--thinking-display", "summarized"] as const;

export const claudeAgent = () => {
  const agent = sandcastle.claudeCode("claude-opus-5-5", {
    env: {
      CLAUDE_CODE_OAUTH_TOKEN: required("CLAUDE_CODE_OAUTH_TOKEN"),
    },
  });
  return {
    ...agent,
    buildPrintCommand: (options: sandcastle.AgentCommandOptions) => {
      const printCommand = agent.buildPrintCommand(options);
      return {
        ...printCommand,
        command: printCommand.command.replace(
          /^claude /,
          `claude ${thinkingFlag.join(" ")} `,
        ),
      };
    },
    buildInteractiveArgs: (options: sandcastle.AgentCommandOptions) => {
      const [claude, ...rest] = agent.buildInteractiveArgs?.(options) ?? [];
      return [claude ?? "claude", ...thinkingFlag, ...rest];
    },
  };
};
