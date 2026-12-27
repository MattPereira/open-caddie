import { chunks } from "./chunks.ts";
import type { RemoteAfkRun } from "./runs.ts";

export type Usage = { context: number; cost: number };

type McpServer = { url: string; headers?: Record<string, string> };
type McpServers = { mcpServers?: { langfuse?: McpServer } };
type ClaudeConfig = McpServers & { projects?: Record<string, McpServers> };

export const langfuseServer = (
  config: ClaudeConfig,
  checkout: string,
): McpServer => {
  const server =
    config.projects?.[checkout]?.mcpServers?.langfuse ??
    config.mcpServers?.langfuse;
  if (!server) {
    throw new Error(
      "No Langfuse MCP in ~/.claude.json: see .agents/skills/retro-remote-afk/KEY.md",
    );
  }
  return server;
};

const RUNS_PER_QUERY = 100;
const QUERY_TIMEOUT_MS = 10_000;
const ROW_LIMIT = 1000;

const usageQuery = (runs: RemoteAfkRun[], now: Date) => ({
  view: "observations",
  dimensions: [{ field: "sessionId" }, { field: "name" }],
  metrics: [
    { measure: "inputTokens", aggregation: "max" },
    { measure: "totalCost", aggregation: "sum" },
  ],
  filters: [
    { column: "type", operator: "=", value: "GENERATION", type: "string" },
    {
      column: "tags",
      operator: "any of",
      value: runs.map((run) => `run:${run.id}`),
      type: "arrayOptions",
    },
  ],
  orderBy: [{ field: "sum_totalCost", direction: "desc" }],
  fromTimestamp: runs.map((run) => run.startedAt).toSorted()[0],
  toTimestamp: now.toISOString(),
  config: { row_limit: ROW_LIMIT },
});

type UsageRow = {
  sessionId: string;
  name: string;
  max_inputTokens: number;
  sum_totalCost: number;
};

type ToolReply = {
  error?: { message: string };
  result?: { isError?: boolean; content: { text: string }[] };
};

const queryRows = async (
  runs: RemoteAfkRun[],
  server: McpServer,
  fetchLike: typeof fetch,
  now: Date,
): Promise<UsageRow[]> => {
  const response = await fetchLike(server.url, {
    method: "POST",
    headers: {
      ...server.headers,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "queryMetrics", arguments: usageQuery(runs, now) },
    }),
    signal: AbortSignal.timeout(QUERY_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Langfuse answered ${response.status}`);
  const body = await response.text();
  const { error, result } = JSON.parse(
    /^data: (.*)$/m.exec(body)?.[1] ?? body,
  ) as ToolReply;
  const text = error?.message ?? result?.content[0].text ?? "";
  if (error || result?.isError) {
    throw new Error(`Langfuse refused the query: ${text}`);
  }
  const { data } = JSON.parse(text) as { data: UsageRow[] };
  if (data.length >= ROW_LIMIT) {
    throw new Error(
      `Langfuse cut its answer at ${ROW_LIMIT} rows, so some runs' cost is missing`,
    );
  }
  return data;
};

export const readUsage = async (
  runs: RemoteAfkRun[],
  server: McpServer,
  fetchLike: typeof fetch,
  now: Date,
): Promise<Map<string, Usage>> => {
  const traced = runs.filter((run) => run.readFrom === "langfuse");
  const rows = await Promise.all(
    chunks(traced, RUNS_PER_QUERY).map((batch) =>
      queryRows(batch, server, fetchLike, now),
    ),
  );
  const usageOf = new Map<string, Usage>();
  for (const row of rows.flat()) {
    const [, runId, n] = /^run-(\d+)-(\d+)-/.exec(row.sessionId) ?? [];
    const id = `${runId}/${n}`;
    const { context, cost } = usageOf.get(id) ?? { context: 0, cost: 0 };
    const isMainAgent = row.name === "LLM Call";
    usageOf.set(id, {
      context: isMainAgent ? Math.max(context, row.max_inputTokens) : context,
      cost: cost + row.sum_totalCost,
    });
  }
  return usageOf;
};
