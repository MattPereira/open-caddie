import { describe, expect, it } from "vitest";
import {
  COMMENT_MARKER,
  commentBody,
  deployPreview,
  type Deployment,
  findReplacement,
  type PreviewVercel,
} from "./preview-deploy";

const commit = { ref: "MattPereira/620-preview", sha: "0890a4e7c6eefd8e" };
const noWait = async () => {};

function deployment(
  id: string,
  state: string,
  createdAt: number = 1,
): Deployment {
  return { id, state, createdAt, url: `https://${id}.vercel.app` };
}

function stepper<T>(steps: T[], fallback: T): () => T {
  let last = fallback;
  return () => (last = steps.shift() ?? last);
}

function fakeVercel(
  created: Deployment,
  states: Record<string, string[]>,
  listed: Deployment[][] = [],
): PreviewVercel {
  const nextList = stepper(listed, []);
  const nextState = new Map(
    Object.entries(states).map(([id, steps]) => [id, stepper(steps, "")]),
  );
  return {
    create: async () => created,
    get: async (id) => deployment(id, nextState.get(id)?.() ?? ""),
    listFor: async () => nextList(),
  };
}

describe("deployPreview", () => {
  it("returns the URL once the deployment is ready", async () => {
    const vercel = fakeVercel(deployment("a", "INITIALIZING"), {
      a: ["BUILDING", "READY"],
    });
    expect(await deployPreview(commit, vercel, noWait)).toEqual({
      ok: true,
      url: "https://a.vercel.app",
    });
  });

  it("follows the deployment Neon replaces a cancelled one with", async () => {
    const first = deployment("a", "INITIALIZING", 1);
    const vercel = fakeVercel(
      first,
      { a: ["CANCELED"], b: ["BUILDING", "READY"] },
      [[first], [first, deployment("b", "QUEUED", 2)]],
    );
    expect(await deployPreview(commit, vercel, noWait)).toEqual({
      ok: true,
      url: "https://b.vercel.app",
    });
  });

  it("fails when nothing replaces a cancelled deployment", async () => {
    const first = deployment("a", "CANCELED");
    const vercel = fakeVercel(first, {}, [[first]]);
    expect(await deployPreview(commit, vercel, noWait)).toMatchObject({
      ok: false,
      reason: expect.stringContaining("nothing replaced it"),
    });
  });

  it("fails with the deployment's link when the build errors", async () => {
    const vercel = fakeVercel(deployment("a", "BUILDING"), { a: ["ERROR"] });
    expect(await deployPreview(commit, vercel, noWait)).toMatchObject({
      ok: false,
      deploymentUrl: "https://a.vercel.app",
    });
  });

  it("gives up on a deployment that never finishes", async () => {
    const vercel = fakeVercel(deployment("a", "QUEUED"), { a: ["BUILDING"] });
    expect(await deployPreview(commit, vercel, noWait)).toMatchObject({
      ok: false,
      reason: expect.stringContaining("did not finish"),
    });
  });

  it("reports the daily cap when Vercel refuses the deployment", async () => {
    const vercel: PreviewVercel = {
      ...fakeVercel(deployment("a", "QUEUED"), {}),
      create: async () => {
        throw new Error("Vercel answered 402: api-deployments-free-per-day");
      },
    };
    expect(await deployPreview(commit, vercel, noWait)).toEqual({
      ok: false,
      reason: "Vercel answered 402: api-deployments-free-per-day",
    });
  });
});

describe("findReplacement", () => {
  const cancelled = deployment("b", "CANCELED", 5);

  it("ignores the cancelled deployment and older ones", () => {
    expect(
      findReplacement(cancelled, [cancelled, deployment("a", "READY", 4)]),
    ).toBeUndefined();
  });

  it("picks the newest", () => {
    expect(
      findReplacement(cancelled, [
        deployment("c", "QUEUED", 6),
        deployment("d", "QUEUED", 7),
      ])?.id,
    ).toBe("d");
  });
});

describe("commentBody", () => {
  it("links the preview", () => {
    expect(
      commentBody(
        { ok: true, url: "https://a.app" },
        commit.sha,
        "https://run",
      ),
    ).toBe(`${COMMENT_MARKER}\n**Preview** of 0890a4e: https://a.app`);
  });

  it("gives the reason and the run when there is no preview", () => {
    expect(
      commentBody({ ok: false, reason: "Capped." }, commit.sha, "https://run"),
    ).toBe(
      `${COMMENT_MARKER}\n**No preview** of 0890a4e: Capped. ([run](https://run))`,
    );
  });
});
