import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { claudeAgent } from "./common";

describe("claudeAgent", () => {
  const original = process.env.CLAUDE_CODE_OAUTH_TOKEN;
  beforeEach(() => {
    process.env.CLAUDE_CODE_OAUTH_TOKEN = "test-token";
  });
  afterEach(() => {
    process.env.CLAUDE_CODE_OAUTH_TOKEN = original;
  });

  const printCommand = () =>
    claudeAgent().buildPrintCommand({
      prompt: "hello",
      dangerouslySkipPermissions: true,
    }).command;

  it("runs the agent on Opus 5.6", () => {
    expect(printCommand()).toMatch(/--model 'claude-opus-5-6'/);
  });

  it("asks Claude Code for summarized thinking", () => {
    expect(printCommand()).toMatch(/^claude --thinking-display summarized /);
  });
});
