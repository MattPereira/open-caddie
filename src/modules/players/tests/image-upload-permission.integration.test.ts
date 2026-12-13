import { describe, expect, it } from "vitest";

import { createFixtures } from "@/test/fixtures";
import * as players from "../server";

describe("Image upload permission", () => {
  const fixtures = createFixtures();

  it("lets a Player upload their own Player image by id or username", async () => {
    const username = `golfer-${crypto.randomUUID().slice(0, 8)}`;
    const player = await fixtures.player({ username });
    expect(
      await players.getImageUploadPermission(
        player.id,
        `users/${player.id}/a.png`,
      ),
    ).toBe("allowed");
    expect(
      await players.getImageUploadPermission(
        player.id,
        `users/${username}/a.png`,
      ),
    ).toBe("allowed");
  });

  it("forbids a Player from uploading another Player's image or a Course image", async () => {
    const player = await fixtures.player();
    const other = await fixtures.player();
    expect(
      await players.getImageUploadPermission(
        player.id,
        `users/${other.id}/a.png`,
      ),
    ).toBe("forbidden");
    expect(
      await players.getImageUploadPermission(player.id, "courses/c1/a.png"),
    ).toBe("forbidden");
  });

  it("lets a Player upload their own Round scorecard, in or out of a Course folder", async () => {
    const player = await fixtures.player();
    const other = await fixtures.player();
    expect(
      await players.getImageUploadPermission(
        player.id,
        `round-scorecards/${player.id}/a.png`,
      ),
    ).toBe("allowed");
    expect(
      await players.getImageUploadPermission(
        player.id,
        `round-scorecards/course-1/${player.id}/a.png`,
      ),
    ).toBe("allowed");
    expect(
      await players.getImageUploadPermission(
        player.id,
        `round-scorecards/${other.id}/a.png`,
      ),
    ).toBe("forbidden");
  });

  it("lets a stored Platform Admin upload anywhere", async () => {
    const admin = await fixtures.player({ isPlatformAdmin: true });
    const other = await fixtures.player();
    for (const pathname of [
      `users/${other.id}/a.png`,
      "courses/c1/a.png",
      `round-scorecards/${other.id}/a.png`,
    ]) {
      expect(await players.getImageUploadPermission(admin.id, pathname)).toBe(
        "allowed",
      );
    }
  });

  it("forbids Course images to a Player, even under their own id", async () => {
    const player = await fixtures.player();
    expect(
      await players.getImageUploadPermission(
        player.id,
        `courses/${player.id}/a.png`,
      ),
    ).toBe("forbidden");
  });

  it("forbids an unknown Player from Course images and other Players' images", async () => {
    const other = await fixtures.player();
    const id = crypto.randomUUID();
    expect(await players.getImageUploadPermission(id, "courses/c1/a.png")).toBe(
      "forbidden",
    );
    expect(
      await players.getImageUploadPermission(id, `users/${other.id}/a.png`),
    ).toBe("forbidden");
  });

  it("refuses a path that names no upload target", async () => {
    const player = await fixtures.player();
    expect(
      await players.getImageUploadPermission(player.id, "elsewhere/a.png"),
    ).toBe("invalid-path");
  });

  it("matches a Player's username only for Player images", async () => {
    const username = `golfer-${crypto.randomUUID().slice(0, 8)}`;
    const player = await fixtures.player({ username });
    expect(
      await players.getImageUploadPermission(
        player.id,
        `round-scorecards/${username}/a.png`,
      ),
    ).toBe("forbidden");
  });

  it("lets a Player the store no longer has upload only to their own id", async () => {
    const id = crypto.randomUUID();
    expect(
      await players.getImageUploadPermission(id, `users/${id}/a.png`),
    ).toBe("allowed");
    expect(
      await players.getImageUploadPermission(
        id,
        `round-scorecards/${id}/a.png`,
      ),
    ).toBe("allowed");
  });

  it("refuses a path whose folder is not at the root or names no id", async () => {
    const admin = await fixtures.player({ isPlatformAdmin: true });
    for (const pathname of [
      `x/users/${admin.id}/a.png`,
      `users/${admin.id}`,
      "x/courses/c1/a.png",
      "courses/c1",
      "courses//a.png",
      `x/round-scorecards/${admin.id}/a.png`,
      `round-scorecards/${admin.id}`,
    ]) {
      expect(await players.getImageUploadPermission(admin.id, pathname)).toBe(
        "invalid-path",
      );
    }
  });
});
