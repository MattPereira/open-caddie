import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { claudeAgent } from "./common";

describe("claudeAgent", () => {
  beforeEach(() => {
    vi.stubEnv("CLAUDE_CODE_OAUTH_TOKEN", "test-token");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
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
