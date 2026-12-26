import { describe, expect, it } from "vitest";
import { retroCount } from "./retro-count";

describe("retroCount", () => {
  it("passes on the count, and what it left out", async () => {
    expect(
      await retroCount(async () => ({
        stdout:
          "7 Remote AFK runs waiting for a Retro, 2 clean.\nStart a Retro\n",
        stderr: "Warning: Langfuse can't be reached (Langfuse answered 503).\n",
      })),
    ).toBe(
      "7 Remote AFK runs waiting for a Retro, 2 clean.\nStart a Retro\nWarning: Langfuse can't be reached (Langfuse answered 503).",
    );
  });

  it("says why when the count fails", async () => {
    const failed = Object.assign(new Error("Command failed: node runs.ts"), {
      stderr: "gh api failed:\nHTTP 502\n",
    });
    expect(await retroCount(() => Promise.reject(failed))).toBe(
      "Couldn't count the Remote AFK runs waiting for a Retro: gh api failed:\nHTTP 502",
    );
  });

  it("says so when the count takes too long", async () => {
    const killed = Object.assign(new Error("Command failed: node runs.ts"), {
      killed: true,
      stderr: "",
    });
    expect(await retroCount(() => Promise.reject(killed))).toBe(
      "Couldn't count the Remote AFK runs waiting for a Retro: it took over 45 seconds",
    );
  });
});
