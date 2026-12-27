import { describe, expect, it } from "vitest";

import type { RemoteAfkRun } from "./runs";
import { now } from "./runs.fixtures";
import { langfuseServer, readUsage } from "./usage";

const run = (id: string, over: Partial<RemoteAfkRun> = {}): RemoteAfkRun =>
  ({
    runId: id.split("/")[0],
    id,
    workflow: "implement",
    title: "",
    startedAt: "2026-12-16T10:00:00Z",
    conclusion: "success",
    url: "",
    readFrom: "langfuse",
    ...over,
  }) as RemoteAfkRun;

const server = {
  url: "https://langfuse.test/mcp",
  headers: { Authorization: "Bearer sk-lf-1" },
};

type Asked = { filters: { column: string; value: string[] }[] } & Record<
  string,
  unknown
>;

const answering = (result: unknown, status = 200) => {
  const asked: Asked[] = [];
  const headers: Headers[] = [];
  const fetchLike: typeof fetch = async (_, init) => {
    headers.push(new Headers(init?.headers));
    asked.push(JSON.parse(String(init?.body)).params.arguments);
    return new Response(
      `event: message\ndata: ${JSON.stringify({ jsonrpc: "2.0", id: 1, result })}\n\n`,
      { status },
    );
  };
  return { asked, headers, fetchLike };
};

const rows = (...data: unknown[]) => ({
  content: [{ type: "text", text: JSON.stringify({ data }) }],
});
const row = (
  sessionId: string,
  name: string,
  max_inputTokens: number,
  sum_totalCost: number,
) => ({ sessionId, name, max_inputTokens, sum_totalCost });

describe("readUsage", () => {
  it("adds up a run's cost over its jobs and subagents, and takes its main agent's largest context", async () => {
    const { fetchLike, headers } = answering(
      rows(
        row("run-5-1-explore", "LLM Call", 74_000, 1.5),
        row("run-5-1-explore", "Subagent LLM Call", 180_000, 0.25),
        row("run-5-1-finish", "LLM Call", 90_000, 0.25),
        row("run-5-2-explore", "LLM Call", 10_000, 4),
      ),
    );
    expect(
      await readUsage(
        [run("5/1"), run("5/2"), run("6/1")],
        server,
        fetchLike,
        now,
      ),
    ).toEqual(
      new Map([
        ["5/1", { context: 90_000, cost: 2 }],
        ["5/2", { context: 10_000, cost: 4 }],
      ]),
    );
    expect(headers[0].get("authorization")).toBe("Bearer sk-lf-1");
  });

  it("asks from the oldest run's start, only about runs Langfuse holds", async () => {
    const { fetchLike, asked } = answering(rows());
    await readUsage(
      [
        run("5/1"),
        run("4/1", { startedAt: "2026-12-15T10:00:00Z" }),
        run("3/1", {
          startedAt: "2026-11-01T10:00:00Z",
          readFrom: "artifact",
          why: "older than Langfuse's 30 days",
        }),
      ],
      server,
      fetchLike,
      now,
    );
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({
      fromTimestamp: "2026-12-15T10:00:00Z",
      toTimestamp: now.toISOString(),
    });
    const tags = asked[0].filters.find((filter) => filter.column === "tags");
    expect(tags?.value).toEqual(["run:5/1", "run:4/1"]);
  });

  it("asks nothing when Langfuse holds none of the runs", async () => {
    const { fetchLike, asked } = answering(rows());
    const older = run("3/1", { readFrom: "artifact", why: "older" });
    expect(await readUsage([older], server, fetchLike, now)).toEqual(new Map());
    expect(asked).toEqual([]);
  });

  it("asks about 100 runs at a time", async () => {
    const { fetchLike, asked } = answering(rows());
    const runs = Array.from({ length: 150 }, (_, i) => run(`${i + 1}/1`));
    await readUsage(runs, server, fetchLike, now);
    expect(asked).toHaveLength(2);
  });

  it("fails when Langfuse refuses the key or the query", async () => {
    await expect(
      readUsage([run("5/1")], server, answering({}, 401).fetchLike, now),
    ).rejects.toThrow("Langfuse answered 401");
    const refused = {
      isError: true,
      content: [{ type: "text", text: "row_limit too high" }],
    };
    await expect(
      readUsage([run("5/1")], server, answering(refused).fetchLike, now),
    ).rejects.toThrow("Langfuse refused the query: row_limit too high");
  });

  it("fails rather than miss the runs past Langfuse's row limit", async () => {
    const full = Array.from({ length: 1000 }, (_, i) =>
      row(`run-${i + 1}-1-implement`, "LLM Call", 1, 1),
    );
    const capped = answering(rows(...full)).fetchLike;
    await expect(readUsage([run("5/1")], server, capped, now)).rejects.toThrow(
      "Langfuse cut its answer at 1000 rows, so some runs' cost is missing",
    );
    const below = answering(rows(...full.slice(1))).fetchLike;
    expect((await readUsage([run("5/1")], server, below, now)).size).toBe(999);
  });
});

describe("langfuseServer", () => {
  const other = { url: "https://other.test", headers: {} };

  it("finds the MCP added for this checkout, else for the user", () => {
    const config = {
      mcpServers: { langfuse: other },
      projects: { "/code/open-caddie": { mcpServers: { langfuse: server } } },
    };
    expect(langfuseServer(config, "/code/open-caddie")).toEqual(server);
    expect(langfuseServer(config, "/code/elsewhere")).toEqual(other);
  });

  it("points at the setup when there is none", () => {
    expect(() => langfuseServer({}, "/code/open-caddie")).toThrow(
      /^No Langfuse MCP in .*KEY\.md$/,
    );
  });
});
