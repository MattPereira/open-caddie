import { describe, expect, it } from "vitest";

import { availabilityEmail } from "../index";

const URL = "https://caddie.test/availability/continue?request=7&token=abc";

const email = (overrides: Partial<Parameters<typeof availabilityEmail>[0]>) =>
  availabilityEmail({
    clubName: "Contra Costa Golf Club",
    firstName: "Ron",
    days: ["2027-01-09", "2027-01-10"],
    url: URL,
    sender: { name: "Matt Pereira", email: "matt@example.com" },
    isReminder: false,
    ...overrides,
  });

describe("An Availability email's text", () => {
  it("comes from the Club and replies to the sender", () => {
    expect(email({})).toMatchObject({
      from: "Contra Costa Golf Club <availability@login.opencaddie.app>",
      reply_to: "matt@example.com",
    });
  });

  it("names the month in the subject, or both when there are two", () => {
    expect(email({}).subject).toBe("Which days can you play in January?");
    const twoMonths = email({ days: ["2027-01-31", "2027-02-06"] });
    expect(twoMonths.subject).toBe(
      "Which days can you play in January or February?",
    );
    expect(twoMonths.text).toContain(
      "a Saturday or Sunday in January or February.",
    );
  });

  it("starts a reminder's subject with Reminder, and changes nothing else", () => {
    expect(email({ isReminder: true })).toEqual({
      ...email({}),
      subject: "Reminder: Which days can you play in January?",
    });
  });

  it("reads in plain text as agreed", () => {
    expect(email({}).text).toBe(`Hi Ron,

We're planning our next Tournament for a Saturday or Sunday in January. Which days could you play?

Choose my days:
${URL}

You aren't signing up yet. This just helps us pick a day.

Trouble with the button? Reply with your days and I'll enter them for you.

Matt Pereira

You're getting this because you play with Contra Costa Golf Club. Don't want these? Reply and I'll stop them.
`);
  });

  it("says the same in HTML, with one button", () => {
    const { html } = email({});
    const paragraphs = [...html.matchAll(/<p[^>]*>(.*?)<\/p>/g)].map((match) =>
      match[1].replaceAll(/<[^>]+>/g, ""),
    );
    expect(paragraphs).toEqual([
      "Hi Ron,",
      "We're planning our next Tournament for a Saturday or Sunday in January. Which days could you play?",
      "Choose my days",
      "You aren't signing up yet. This just helps us pick a day.",
      "Trouble with the button? Reply with your days and I'll enter them for you.",
      "Matt Pereira",
      "You're getting this because you play with Contra Costa Golf Club. Don't want these? Reply and I'll stop them.",
    ]);
    expect(html.match(/<a /g)).toHaveLength(1);
    expect(html).toContain(`href="${URL.replace("&", "&amp;")}"`);
  });

  it("escapes names in the HTML", () => {
    const { html } = email({
      clubName: "<b>Club</b>",
      firstName: "<i>Ron</i>",
      sender: { name: "M & <u>P</u>", email: "matt@example.com" },
    });
    expect(html).toContain("Hi &lt;i&gt;Ron&lt;/i&gt;,");
    expect(html).toContain("M &amp; &lt;u&gt;P&lt;/u&gt;");
    expect(html).toContain("play with &lt;b&gt;Club&lt;/b&gt;.");
  });

  it("quotes a Club name that would break the sender", () => {
    expect(email({ clubName: 'Aces, "Inc"\n<Golf>' }).from).toBe(
      String.raw`"Aces, \"Inc\" <Golf>" <availability@login.opencaddie.app>`,
    );
  });

  it("greets a Player with no first name without one", () => {
    for (const firstName of [null, " "])
      expect(email({ firstName }).text).toMatch(/^Hi,\n/);
    expect(email({ firstName: " Ron " }).text).toMatch(/^Hi Ron,\n/);
  });
});
