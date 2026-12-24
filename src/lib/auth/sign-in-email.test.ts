import { beforeEach, expect, it, vi } from "vitest";

import { sendSignInEmail } from "./sign-in-email";

const LINK = "https://opencaddie.test/api/auth/magic-link/verify?token=abc";

const fetch = vi.fn();

beforeEach(() => {
  fetch.mockReset();
  vi.stubGlobal("fetch", fetch);
  vi.stubEnv("AUTH_RESEND_KEY", "re_test_key");
});

it("emails the link through Resend from the sign-in sender", async () => {
  fetch.mockResolvedValue(new Response("{}", { status: 200 }));

  await sendSignInEmail({ to: "pat@example.com", url: LINK, code: "042517" });

  const [url, init] = fetch.mock.calls[0];
  expect(url).toBe("https://api.resend.com/emails");
  expect(init.method).toBe("POST");
  expect(init.headers["Content-Type"]).toBe("application/json");
  expect(init.headers.Authorization).toBe("Bearer re_test_key");
  const body = JSON.parse(init.body);
  expect(body).toMatchObject({
    from: "Open Caddie <auth@login.opencaddie.app>",
    to: "pat@example.com",
    subject: "042517 is your Open Caddie code",
  });
  expect(body.text).toContain(LINK);
  expect(body.html).toContain(`href="${LINK}"`);
});

it("leads with the code, then the link, with how long each lasts", async () => {
  fetch.mockResolvedValue(new Response("{}", { status: 200 }));

  await sendSignInEmail({ to: "pat@example.com", url: LINK, code: "042517" });

  const body = JSON.parse(fetch.mock.calls[0][1].body);
  const lifetimes = "The code lasts 10 minutes. The link lasts 24 hours.";
  expect(body.text).toMatch(
    /^Enter this code on the sign-in page: 042517\n\nOr sign in with this link:\n/,
  );
  expect(body.text).toContain(lifetimes);
  expect(body.html).toContain(">042517</td>");
  expect(body.html.indexOf("042517")).toBeLessThan(body.html.indexOf(LINK));
  expect(body.html).toContain(lifetimes);
});

it("escapes the link in the email's HTML", async () => {
  fetch.mockResolvedValue(new Response("{}", { status: 200 }));

  await sendSignInEmail({
    to: "pat@example.com",
    url: `${LINK}&b="<c>"`,
    code: "042517",
  });

  const body = JSON.parse(fetch.mock.calls[0][1].body);
  expect(body.html).toContain("token=abc&amp;b=&quot;&lt;c&gt;&quot;");
});

it("fails when Resend refuses, so the form can say it couldn't send", async () => {
  fetch.mockResolvedValue(new Response("invalid key", { status: 401 }));

  await expect(
    sendSignInEmail({ to: "pat@example.com", url: LINK, code: "042517" }),
  ).rejects.toThrow("Resend refused the sign-in email: invalid key");
});
