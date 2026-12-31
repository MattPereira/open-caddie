---
status: accepted
date: 2026-12-30
---

# Availability Request emails sign the Player in

The button in an Availability Request email carries a one-time sign-in link that lasts 7 days. It opens a small page with one Continue button, and opening it does nothing else. Pressing Continue spends the link, signs the Player in and opens the answering page, an ordinary page that signed-in Players also reach from home. Every page requires sign-in ([ADR 0013](0013-every-page-requires-sign-in.md)), and on 2026-12-30 only 2 of the Club's 33 Club Members had a session, many of them older people who aren't tech savvy, so asking them to sign in first would lose answers.

The Continue page exists because mail scanners open links. A link that signed the Player in when opened would be spent by the scanner, and the Player would land on normal sign-in, the step this decision avoids.

**Accepted risk:** whoever presses Continue first is signed in as that Player, for up to 400 days. A forwarded email, or a shared inbox, is enough. This was judged acceptable for a small club, to get Players signed in. Tighten it once most of them are.

## Considered options

- **A plain link, then normal sign-in.** The simplest and safest. Rejected for now: typing an email address and a code is the step most likely to stop these Players.
- **A link that signs the Player in as soon as it opens.** One press fewer. Rejected: mail scanners would spend it.
- **A page that takes answers without sign-in.** Rejected: it leaves Players signed out, and makes the answering page an exception to ADR 0013.
- **A separate email to sign in, sent first.** Rejected: it gives no reason to click, and doubles the sends against Resend's 100 a day.
- **An "Email me a new link" button for a used or expired link.** Not built: we would have to remember whose link it was, and add a screen and a way to send. Add it if Players get stuck there.

## Consequences

- The Continue page must open signed out, so it goes on the proxy's list of open paths. To keep ADR 0013's protection it reads no Postgres, so it can't tell that a link is used until Continue is pressed.
- A signed-in Player who opens the link skips the Continue page and goes straight to the answering page. The link stays unspent.
- A signed-out Player who presses Continue on a used or expired link goes to normal sign-in, then to the answering page. The login page's message for a dead link says links last 24 hours, so it needs wording that fits these too.
- Platform Admins get a plain link and sign in normally, because their access is much wider.
- Ordinary sign-in links still sign in when opened, and last 24 hours.
