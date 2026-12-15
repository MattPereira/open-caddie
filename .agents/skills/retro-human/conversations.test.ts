import { describe, expect, it } from "vitest";

import { dayConversations, parseDay } from "./conversations";

const now = new Date("2026-12-15T18:00:00Z");

type Entry = Record<string, unknown>;

let nextId = 0;
const entry = (
  type: "user" | "assistant",
  timestamp: string,
  content: unknown,
  rest: Entry = {},
): Entry => ({
  type,
  uuid: `uuid-${nextId++}`,
  timestamp,
  message: { content },
  ...rest,
});
const typed = (timestamp: string, text: string, rest: Entry = {}) =>
  entry("user", timestamp, text, { origin: { kind: "human" }, ...rest });
const reply = (timestamp: string, text: string, rest: Entry = {}) =>
  entry("assistant", timestamp, [{ type: "text", text }], rest);

const session = (name: string, ...entries: Entry[]) => ({
  name,
  jsonl: entries.map((line) => JSON.stringify(line)).join("\n"),
});

const NOON = "2026-12-14T20:00:00Z";
const LATER = "2026-12-14T20:05:00Z";

describe("parseDay", () => {
  it("defaults to yesterday in Pacific time", () => {
    expect(parseDay([], now)).toBe("2026-12-14");
    expect(parseDay([], new Date("2026-12-15T07:30:00Z"))).toBe("2026-12-13");
  });

  it("takes a date", () => {
    expect(parseDay(["2026-12-11"], now)).toBe("2026-12-11");
  });

  it("rejects anything else", () => {
    expect(() => parseDay(["yesterday"], now)).toThrow(/yyyy-mm-dd/);
    expect(() => parseDay(["2026-02-30"], now)).toThrow(/yyyy-mm-dd/);
    expect(() => parseDay(["2026-12-11", "2026-12-12"], now)).toThrow(
      /one date/,
    );
  });
});

describe("dayConversations", () => {
  it("prints what Matt typed and the replies, with Pacific times", () => {
    const { text, sessions } = dayConversations(
      [session("a", typed(NOON, "why is that?"), reply(LATER, "Because."))],
      "2026-12-14",
    );
    expect(sessions).toBe(1);
    expect(text).toBe(
      "== session a ==\n\n[12:00] MATT: why is that?\n\n[12:05] AGENT: Because.\n",
    );
  });

  it("keeps only the day asked for, midnight to midnight Pacific", () => {
    const { text } = dayConversations(
      [
        session(
          "a",
          typed("2026-12-14T07:59:59Z", "the night before"),
          typed("2026-12-14T08:00:00Z", "first"),
          typed("2026-12-15T07:59:59Z", "last"),
          typed("2026-12-15T08:00:00Z", "the day after"),
        ),
      ],
      "2026-12-14",
    );
    expect(text).toContain("[00:00] MATT: first");
    expect(text).toContain("[23:59] MATT: last");
    expect(text).not.toContain("the night before");
    expect(text).not.toContain("the day after");
  });

  it("leaves out sessions Matt never typed in that day", () => {
    const { text, sessions } = dayConversations(
      [
        session(
          "worker",
          typed(
            NOON,
            "Please carry out this task from my Orca coordinator by following the brief",
          ),
          typed(LATER, "You have 1 orchestration message. Run `orca-ide`"),
          reply(LATER, "PR opened."),
        ),
        session(
          "older",
          typed("2026-12-13T20:00:00Z", "hello"),
          reply(NOON, "Still working."),
        ),
      ],
      "2026-12-14",
    );
    expect(sessions).toBe(0);
    expect(text).toBe("");
  });

  it("leaves out tool results, skill text, notifications and subagents", () => {
    const { text } = dayConversations(
      [
        session(
          "a",
          typed(NOON, "go"),
          entry("user", NOON, [{ type: "tool_result", content: "tool noise" }]),
          entry("user", NOON, "Base directory for this skill", {
            isMeta: true,
          }),
          entry("user", NOON, "<task-notification>", {
            origin: { kind: "task-notification" },
          }),
          reply(NOON, "subagent noise", { isSidechain: true }),
          entry("assistant", NOON, [
            { type: "thinking", thinking: "thought noise" },
            { type: "tool_use", name: "Bash" },
          ]),
        ),
      ],
      "2026-12-14",
    );
    expect(text).toBe("== session a ==\n\n[12:00] MATT: go\n");
  });

  it("shows a slash command as Matt typed it", () => {
    const { text } = dayConversations(
      [
        session(
          "a",
          typed(
            NOON,
            "<command-message>grill-with-docs</command-message>\n<command-name>/grill-with-docs</command-name>\n<command-args>issue 624</command-args>",
          ),
        ),
      ],
      "2026-12-14",
    );
    expect(text).toContain("MATT: /grill-with-docs issue 624\n");
  });

  it("prints a message copied into a resumed session once", () => {
    const first = typed(NOON, "only once");
    const { text, sessions } = dayConversations(
      [session("a", first), session("b", first)],
      "2026-12-14",
    );
    expect(sessions).toBe(1);
    expect(text.match(/only once/g)).toHaveLength(1);
  });

  it("orders sessions by their first message and skips a cut-off line", () => {
    const late = session("late", typed(LATER, "second"));
    const { text } = dayConversations(
      [
        { ...late, jsonl: `${late.jsonl}\n{"type":"user","mess` },
        session("early", typed(NOON, "first")),
      ],
      "2026-12-14",
    );
    expect(text.indexOf("session early")).toBeLessThan(
      text.indexOf("session late"),
    );
  });
});
