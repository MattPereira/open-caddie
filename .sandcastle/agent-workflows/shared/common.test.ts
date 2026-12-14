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

  it("asks for summarized thinking on interactive runs too", () => {
    const args = claudeAgent().buildInteractiveArgs({
      prompt: "Do the task",
      dangerouslySkipPermissions: true,
    });

    expect(args.slice(0, -1)).toEqual(
      expect.arrayContaining(["--thinking-display", "summarized"]),
    );
    expect(args.at(-1)).toBe("Do the task");
  });
});
