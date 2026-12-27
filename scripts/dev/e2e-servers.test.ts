import { describe, expect, it } from "vitest";

import { AGENT_PORT_TRIES, agentServerPort } from "./dev-agent-server";
import { e2eServers } from "./e2e-servers";

const linked = (path: string) => ({ path, linked: true });
const main = { path: "/work/open-caddie", linked: false };
const paths = Array.from({ length: 2000 }, (_, i) => `/checkout-${i}`);

describe("e2eServers", () => {
  it("keeps today's ports and database in the main checkout and CI", () => {
    expect(e2eServers(main, {})).toEqual({
      port: 3100,
      unreachablePort: 3101,
      databaseUrl: "postgresql:///open_caddie_e2e?host=/var/run/postgresql",
      seedRoutesName: "open-caddie-e2e-seed-routes.txt",
    });
  });

  it("gives a linked worktree its own ports, database and seed routes, the same on every run", () => {
    const a = e2eServers(linked("/work/a"), {});
    const b = e2eServers(linked("/work/b"), {});
    expect(e2eServers(linked("/work/a"), {})).toEqual(a);
    expect(a.databaseUrl).toMatch(
      /^postgresql:\/\/\/oc_e2e_[a-f0-9]{16}\?host=\/var\/run\/postgresql$/,
    );
    const values = [...Object.values(a), ...Object.values(b)];
    expect(new Set(values).size).toBe(values.length);
  });

  it("takes the database from E2E_DATABASE_URL when it is set", () => {
    const url = "postgres://postgres:postgres@localhost:5432/open_caddie_e2e";
    for (const checkout of [main, linked("/work/a")]) {
      expect(e2eServers(checkout, { E2E_DATABASE_URL: url }).databaseUrl).toBe(
        url,
      );
    }
  });

  it("never shares a port with an agent server, even one that tried further ports", () => {
    const first = paths.map(agentServerPort);
    const agent = {
      low: Math.min(...first),
      high: Math.max(...first) + AGENT_PORT_TRIES - 1,
    };
    const e2e = [main, ...paths.map(linked)].flatMap((checkout) => {
      const { port, unreachablePort } = e2eServers(checkout, {});
      return [port, unreachablePort];
    });
    expect(
      e2e.filter((port) => port >= agent.low && port <= agent.high),
    ).toEqual([]);
  });

  it("keeps worktrees in 4200-4982, clear of the ports Chromium blocks and db:studio's 4983", () => {
    const ports = paths.flatMap((path) => {
      const { port, unreachablePort } = e2eServers(linked(path), {});
      return [port, unreachablePort];
    });
    expect(Math.min(...ports)).toBeGreaterThanOrEqual(4200);
    expect(Math.max(...ports)).toBeLessThanOrEqual(4982);
    expect(new Set(ports).size).toBeGreaterThan(700);
  });

  it("never gives one worktree's second port to another as its first", () => {
    const servers = paths.map((path) => e2eServers(linked(path), {}));
    const firsts = new Set(servers.map(({ port }) => port));
    expect(
      servers.filter(({ unreachablePort }) => firsts.has(unreachablePort)),
    ).toEqual([]);
  });
});
