import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const WORKFLOW = readFileSync(
  join(import.meta.dirname, "../workflows/agent-review.yml"),
  "utf8",
);
const BRANCH = "agent/issue-1";
const FALLBACK_BRANCH = `${BRANCH}-99`;
const GH = `
echo "$*" >> "$DIR/gh-calls"
case "$1 $2" in
  "pr view")
    [ -f "$DIR/pr.json" ] || exit 1
    while [ $# -gt 0 ]; do
      if [ "$1" = "--jq" ]; then exec jq -r "$2" "$DIR/pr.json"; fi
      shift
    done
    cat "$DIR/pr.json" ;;
  "pr comment")
    while [ "$1" != "--body-file" ]; do shift; done
    cp "$2" "$DIR/comment.md" ;;
esac`;

let dir: string;
let headSha: string;
let fixSha: string;

const cleanEnv = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
);

function git(...args: string[]) {
  return execFileSync("git", args, {
    cwd: join(dir, "clone"),
    env: cleanEnv,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();
}

function commit(message: string) {
  git(
    "-c",
    "user.name=t",
    "-c",
    "user.email=t@example.com",
    "commit",
    "--allow-empty",
    "-m",
    message,
  );
  return git("rev-parse", "HEAD");
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "agent-review-push-"));
  mkdirSync(join(dir, "bin"));
  mkdirSync(join(dir, "clone"));
  writeFileSync(join(dir, "bin/gh"), `#!/usr/bin/env bash\n${GH}\n`);
  chmodSync(join(dir, "bin/gh"), 0o755);
  execFileSync("git", ["init", "-q", "--bare", join(dir, "remote.git")], {
    env: cleanEnv,
  });
  git("init", "-q", "-b", BRANCH);
  headSha = commit("the PR");
  git("push", join(dir, "remote.git"), `HEAD:refs/heads/${BRANCH}`);
  fixSha = commit("the review's fix");
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function stepScript(name: string) {
  const step = WORKFLOW.split(/^ {6}- name: /m).find((text) =>
    text.startsWith(`${name}\n`),
  );
  const script = step?.split(/^ {8}run: \|\n/m)[1];
  if (!script) throw new Error(`No step "${name}" with a run block`);
  return script.replace(/^ {10}/gm, "").replaceAll("/tmp/", `${dir}/`);
}

function runStep(name: string, env: Record<string, string> = {}) {
  const output = join(dir, "output");
  writeFileSync(output, "");
  const { status, stderr } = spawnSync("bash", ["-e", "-c", stepScript(name)], {
    cwd: join(dir, "clone"),
    encoding: "utf8",
    env: {
      ...cleanEnv,
      PATH: `${join(dir, "bin")}:${process.env.PATH}`,
      DIR: dir,
      RUNNER_TEMP: dir,
      GITHUB_OUTPUT: output,
      GH_TOKEN: "token",
      GH_REPO: "owner/repo",
      PR_NUMBER: "7",
      BRANCH,
      FALLBACK_BRANCH,
      BASE_REF: "main",
      HEAD_SHA: headSha,
      PROVENANCE: "",
      RUN_URL: "https://example.com/run",
      CORRECTION_NOTE: "",
      GIT_CONFIG_COUNT: "1",
      GIT_CONFIG_KEY_0: `url.${join(dir, "remote.git")}.insteadOf`,
      GIT_CONFIG_VALUE_0: "https://github.com/owner/repo.git",
      ...env,
    },
  });
  expect(stderr).not.toContain("unbound variable");
  const outputs = Object.fromEntries(
    readFileSync(output, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => line.split(/=(.*)/s).slice(0, 2)),
  );
  return { status, outputs };
}

function prIs(state: string, headRefOid = headSha) {
  writeFileSync(join(dir, "pr.json"), JSON.stringify({ state, headRefOid }));
}

function remoteBranches() {
  const refs = git("ls-remote", "--heads", join(dir, "remote.git"));
  return Object.fromEntries(
    refs
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const [sha, ref] = line.split("\t");
        return [ref.replace("refs/heads/", ""), sha];
      }),
  );
}

function ghCalls() {
  const file = join(dir, "gh-calls");
  return existsSync(file) ? readFileSync(file, "utf8") : "";
}

describe("Push the review's fixes", () => {
  const push = () => runStep("Push the review's fixes");

  it("pushes to the branch of an open PR that hasn't moved", () => {
    prIs("OPEN");

    expect(push()).toEqual({ status: 0, outputs: { pushed: "true" } });
    expect(remoteBranches()).toEqual({ [BRANCH]: fixSha });
  });

  it.each(["MERGED", "CLOSED"])(
    "doesn't recreate the deleted branch of a %s PR",
    (state) => {
      git("push", join(dir, "remote.git"), `:refs/heads/${BRANCH}`);
      prIs(state);

      expect(push()).toEqual({
        status: 0,
        outputs: {
          fallback: "true",
          state,
          reason: `#7 was ${state.toLowerCase()} during this run`,
        },
      });
      expect(remoteBranches()).toEqual({ [FALLBACK_BRANCH]: fixSha });
    },
  );

  it("leaves the branch alone when the PR's head moved", () => {
    prIs("OPEN", "0".repeat(40));

    expect(push().outputs).toEqual({
      fallback: "true",
      state: "OPEN",
      reason: `\`${BRANCH}\` moved during this run`,
    });
    expect(remoteBranches()).toEqual({
      [BRANCH]: headSha,
      [FALLBACK_BRANCH]: fixSha,
    });
  });

  it("falls back when GitHub rejects the push", () => {
    prIs("OPEN");
    git("checkout", "-q", "--detach", headSha);
    const theirs = commit("someone else's push");
    git("push", join(dir, "remote.git"), `HEAD:refs/heads/${BRANCH}`);
    git("checkout", "-q", BRANCH);

    expect(push().outputs).toMatchObject({ fallback: "true", state: "OPEN" });
    expect(remoteBranches()).toEqual({
      [BRANCH]: theirs,
      [FALLBACK_BRANCH]: fixSha,
    });
  });

  it("keeps the fixes when the PR can't be read", () => {
    expect(push()).toMatchObject({
      status: 0,
      outputs: { fallback: "true", state: "UNKNOWN" },
    });
    expect(remoteBranches()).toEqual({
      [BRANCH]: headSha,
      [FALLBACK_BRANCH]: fixSha,
    });
  });
});

describe("after a merge during the run", () => {
  it("says in the verdict that the fixes were not applied, and where they are", () => {
    writeFileSync(join(dir, "review-verdict.md"), "## Standards: pass\n");

    const { status } = runStep("Post the verdict on the pull request", {
      FALLBACK: "true",
      FALLBACK_URL: "",
      REASON: "#7 was merged during this run",
    });

    expect(status).toBe(0);
    const comment = readFileSync(join(dir, "comment.md"), "utf8");
    expect(comment).toContain(
      "fixes were **not applied**: #7 was merged during this run.",
    );
    expect(comment).toContain(`They are on \`${FALLBACK_BRANCH}\``);
  });

  it("posts the findings as a plain comment, not a review of a commit the PR lacks", () => {
    writeFileSync(
      join(dir, "review-comments.json"),
      JSON.stringify({ comments: [{ path: "a.ts", line: 3, body: "Why?" }] }),
    );

    const { status } = runStep("Post the inline comments", {
      TARGET: "7",
      FIXES_WITHOUT_PR: "true",
    });

    expect(status).toBe(0);
    expect(readFileSync(join(dir, "comment.md"), "utf8")).toContain(
      "**`a.ts:3`**\n\nWhy?",
    );
    expect(ghCalls()).not.toContain("api");
  });
});

describe("Mark the pull request ready", () => {
  it.each([
    { state: "OPEN", outputs: { ready: "true" }, marked: true },
    { state: "MERGED", outputs: {}, marked: false },
    { state: "CLOSED", outputs: {}, marked: false },
  ])("a PR that is $state: $marked", ({ state, outputs, marked }) => {
    prIs(state);
    writeFileSync(join(dir, "review-verdict.md"), "## Standards: pass\n");

    expect(runStep("Mark the pull request ready")).toEqual({
      status: 0,
      outputs,
    });
    expect(ghCalls().includes("pr ready 7")).toBe(marked);
  });
});
