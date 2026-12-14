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

export const screenshotRules = (): string =>
  fs.readFileSync("docs/agents/screenshots.md", "utf8");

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
          "claude ",
          "claude --thinking-display summarized ",
        ),
      };
    },
  };
};
