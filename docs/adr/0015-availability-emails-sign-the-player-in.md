---
status: accepted
date: 2026-12-30
---

# Availability Request emails sign the Player in

The button in an Availability Request email is a one-time sign-in link that lasts 7 days and opens the page for answering. Every page requires sign-in ([ADR 0013](0013-every-page-requires-sign-in.md)), and on 2026-12-30 only 2 of the Club's 33 Club Members had a session, many of them older people who aren't tech savvy, so asking them to sign in first would lose answers.

**Accepted risk:** whoever opens the link first is signed in as that Player, for up to 400 days. A forwarded email, or a shared inbox, is enough. This was judged acceptable for a small club, to get Players signed in. Tighten it once most of them are.

## Considered options

- **A plain link, then normal sign-in.** The simplest and safest. Rejected for now: typing an email address and a code is the step most likely to stop these Players.
- **A page that takes answers without sign-in.** Rejected: it leaves Players signed out, and adds a second kind of link and an exception to ADR 0013.
- **A separate email to sign in, sent first.** Rejected: it gives no reason to click, and doubles the sends against Resend's 100 a day.

## Consequences

- Platform Admins get a plain link and sign in normally, because their access is much wider.
- The link works once, so a mail scanner that opens it uses it up. That records no answer, and the Player falls back to normal sign-in. The error path must return to the answering page, so a Player who is already signed in can reopen a used link.
- Ordinary sign-in links still last 24 hours.
