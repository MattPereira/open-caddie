import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { claudeAgent } from "./common";

describe("claudeAgent", () => {
  beforeEach(() => {
    vi.stubEnv("CLAUDE_CODE_OAUTH_TOKEN", "token");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("asks Claude Code for summarized thinking, so the transcript shows the agent's reasoning", () => {
    const { command, stdin } = claudeAgent().buildPrintCommand({
      prompt: "Do the task",
      dangerouslySkipPermissions: true,
    });

    expect(command).toMatch(/^claude /);
    expect(command).toContain("--thinking-display summarized");
    expect(command).toContain("--print");
    expect(command).toContain("--dangerously-skip-permissions");
    expect(command).toContain("--model 'claude-opus-5-5'");
    expect(stdin).toBe("Do the task");
  });
});
