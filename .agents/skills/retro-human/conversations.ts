#!/usr/bin/env node
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const TIME_ZONE = "America/Los_Angeles";
const PROJECT = "open-caddie";
const ORCA_PROMPT =
  /^(Please carry out this task from my Orca coordinator|You have \d+ orchestration message)/;

const USAGE = `Usage: node .agents/skills/retro-human/conversations.ts [yyyy-mm-dd]

  Writes what Matt typed and what agents replied on that day (default:
  yesterday, Pacific time) to a file, and prints its path.`;

type Session = { name: string; jsonl: string };

type TranscriptLine = {
  type?: string;
  uuid?: string;
  timestamp?: string;
  isMeta?: boolean;
  isSidechain?: boolean;
  origin?: { kind?: string };
  message?: { content?: string | { type: string; text?: string }[] };
};

type Message = { at: Date; who: "MATT" | "AGENT"; text: string };

const dateFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const timeFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
});

export const parseDay = (argv: string[], now: Date): string => {
  if (argv.length > 1) throw new Error("Expected at most one date");
  const [day] = argv;
  if (day === undefined) {
    const yesterday = new Date(`${dateFormat.format(now)}T00:00:00Z`);
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    return yesterday.toISOString().slice(0, 10);
  }
  const date = new Date(`${day}T00:00:00Z`);
  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== day
  ) {
    throw new Error(`Expected a date as yyyy-mm-dd, got "${day}"`);
  }
  return day;
};

const parseLine = (line: string): TranscriptLine | undefined => {
  try {
    return JSON.parse(line) as TranscriptLine;
  } catch {
    return undefined;
  }
};

const asTyped = (text: string): string => {
  const command = /<command-name>([^]*?)<\/command-name>/.exec(text)?.[1];
  if (command === undefined) return text;
  const args = /<command-args>([^]*?)<\/command-args>/.exec(text)?.[1] ?? "";
  return `${command} ${args}`.trim();
};

const toMessage = (line: TranscriptLine): Message | undefined => {
  if (line.isMeta || line.isSidechain || !line.timestamp) return undefined;
  const content = line.message?.content ?? [];
  const text = (
    typeof content === "string"
      ? content
      : content.flatMap((block) =>
          block.type === "text" ? [block.text ?? ""] : [],
        ).join("\n")
  ).trim();
  if (text === "") return undefined;
  const at = new Date(line.timestamp);
  if (line.type === "assistant") return { at, who: "AGENT", text };
  if (line.type !== "user" || line.origin?.kind !== "human") return undefined;
  if (ORCA_PROMPT.test(text)) return undefined;
  return { at, who: "MATT", text: asTyped(text) };
};

export const dayConversations = (
  sessions: Session[],
  day: string,
): { text: string; sessions: number } => {
  const seen = new Set<string>();
  const conversations = sessions
    .map(({ name, jsonl }) => ({
      name,
      messages: jsonl.split("\n").flatMap((raw) => {
        const line = parseLine(raw);
        const message = line && toMessage(line);
        if (!message || dateFormat.format(message.at) !== day) return [];
        if (line.uuid) {
          if (seen.has(line.uuid)) return [];
          seen.add(line.uuid);
        }
        return [message];
      }),
    }))
    .filter(({ messages }) => messages.some(({ who }) => who === "MATT"))
    .sort((a, b) => a.messages[0].at.getTime() - b.messages[0].at.getTime());

  return {
    sessions: conversations.length,
    text: conversations
      .map(({ name, messages }) =>
        [
          `== session ${name} ==`,
          ...messages.map(
            ({ at, who, text }) => `[${timeFormat.format(at)}] ${who}: ${text}`,
          ),
        ].join("\n\n"),
      )
      .map((conversation) => `${conversation}\n`)
      .join("\n"),
  };
};

const readSessions = (day: string): Session[] => {
  const projects = join(homedir(), ".claude", "projects");
  const dayStart = new Date(`${day}T00:00:00Z`);
  return readdirSync(projects)
    .filter((project) => project.includes(PROJECT))
    .flatMap((project) =>
      readdirSync(join(projects, project))
        .filter((file) => file.endsWith(".jsonl"))
        .map((file) => ({
          name: `${project}/${file.replace(/\.jsonl$/, "")}`,
          path: join(projects, project, file),
        })),
    )
    .filter(({ path }) => statSync(path).mtime >= dayStart)
    .map(({ name, path }) => ({ name, jsonl: readFileSync(path, "utf8") }));
};

function main() {
  let day;
  try {
    day = parseDay(process.argv.slice(2), new Date());
  } catch (error) {
    console.error(`${(error as Error).message}\n\n${USAGE}`);
    process.exit(1);
  }

  const { text, sessions } = dayConversations(readSessions(day), day);
  if (sessions === 0) {
    console.log(`${day}: Matt typed in no ${PROJECT} session.`);
    return;
  }
  const path = join(mkdtempSync(join(tmpdir(), "retro-human-")), `${day}.txt`);
  writeFileSync(path, text);
  console.log(
    `${day}: ${sessions} session(s), about ${Math.round(text.length / 4000)}k tokens, in ${path}`,
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
