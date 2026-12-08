import { execFile, spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { stripVTControlCharacters, promisify } from "node:util";

const run = promisify(execFile);
const server = spawn("next", ["dev", ...process.argv.slice(2)], {
  stdio: ["inherit", "pipe", "inherit"],
});

let origin: string | undefined;
let opening = false;
let stopped = false;
server.stdout.pipe(process.stdout, { end: false });
createInterface({ input: server.stdout }).on("line", (output) => {
  const line = stripVTControlCharacters(output);
  const localUrl = line.match(/^- Local:\s+(https?:\/\/\S+)$/)?.[1];
  if (localUrl) origin = new URL(localUrl).origin;
  if (origin && !opening && !stopped && line.includes("Ready in")) {
    opening = true;
    void openAdminSession(origin).catch(() => {
      if (!stopped) {
        console.warn("Could not open an admin session. Sign in from the app.");
      }
    });
  }
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    stopped = true;
    server.kill(signal);
  });
}
server.on("error", (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
server.on("exit", (code, signal) => {
  stopped = true;
  process.exitCode = code ?? (signal === "SIGINT" ? 130 : 143);
});

async function openAdminSession(origin: string) {
  const { stdout } = await run("pnpm", ["-s", "db:sign-in", "admin", origin], {
    timeout: 15_000,
  });
  if (stopped) return;
  const opener =
    process.platform === "darwin"
      ? ["open"]
      : process.platform === "win32"
        ? ["rundll32.exe", "url.dll,FileProtocolHandler"]
        : ["xdg-open"];
  const [command, ...args] = opener;
  await run(command, [...args, stdout.trim()]);
}
