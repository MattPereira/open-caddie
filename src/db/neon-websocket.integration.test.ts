import { connect, type AddressInfo } from "node:net";
import { Client } from "@neondatabase/serverless";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-serverless";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import ws, { WebSocketServer, createWebSocketStream } from "ws";

import { connectionHost } from "./connection";

function postgresSocket() {
  const connectionString = process.env.DATABASE_URL ?? "";
  const host = connectionHost({ connectionString }, process.env);
  const port = Number(new URL(connectionString).port || 5432);
  return host.startsWith("/")
    ? connect(`${host}/.s.PGSQL.${port}`)
    : connect(port, host);
}

async function startNeonProxy() {
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  server.on("connection", (socket) => {
    const driverSide = createWebSocketStream(socket);
    const postgresSide = postgresSocket();
    driverSide.on("error", () => postgresSide.destroy());
    postgresSide.on("error", () => driverSide.destroy());
    driverSide.pipe(postgresSide).pipe(driverSide);
  });
  await new Promise((resolve) => server.once("listening", resolve));
  return server;
}

function urlWithHost(connectionString: string) {
  const url = new URL(connectionString);
  url.hostname ||= "localhost";
  return url.toString();
}

function neonClient(proxy: WebSocketServer) {
  const { port } = proxy.address() as AddressInfo;
  const client = new Client(urlWithHost(process.env.DATABASE_URL ?? ""));
  client.neonConfig.webSocketConstructor = ws;
  client.neonConfig.wsProxy = () => `127.0.0.1:${port}`;
  client.neonConfig.useSecureWebSocket = false;
  client.neonConfig.pipelineConnect = false;
  return client;
}

describe("the Neon driver over ws", () => {
  let proxy: WebSocketServer;
  let client: Client;

  beforeAll(async () => {
    proxy = await startNeonProxy();
    client = neonClient(proxy);
    await client.connect();
  });

  afterAll(async () => {
    await client.end();
    await new Promise((resolve) => proxy.close(resolve));
  });

  it("commits a transaction", async () => {
    const db = drizzle(client);
    await db.transaction(async (tx) => {
      await tx.execute(sql`create temp table notes (body text)`);
      await tx.execute(sql`insert into notes values (${"hello ⛳"})`);
    });

    const { rows } = await db.execute(sql`select body from notes`);
    expect(rows).toEqual([{ body: "hello ⛳" }]);
  });

  it("reads a result of many megabytes and many rows", async () => {
    const { rows } = await drizzle(client).execute<{ body: string }>(
      sql`select repeat('x', 1000) as body from generate_series(1, 20000)`,
    );

    expect(rows).toHaveLength(20_000);
    expect(rows.every(({ body }) => body.length === 1000)).toBe(true);
  });
});
