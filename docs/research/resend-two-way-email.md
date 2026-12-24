# What can Resend do for emails that Players answer?

Research for [#827](https://github.com/MattPereira/open-caddie/issues/827). Resend's docs read 2026-12-24. No email was sent, no Resend API was called and no setting or DNS record was looked up or changed.

"Inference" marks our reasoning from cited facts. "Unverified" marks what no primary source settled.

## Answer

**Yes. Resend can carry the whole conversation on the free plan, with three conditions.**

1. **Use Resend's plain Receiving, with our own agent.** Give every email its own reply address. Resend's newer Inboxes and built-in agent fit worse: an Inbox is a single address, and the agent only labels, files and drafts.
2. **An email link must open a page, never record an answer.** Mail scanners open links. The Player's answer is saved by a button press (a `POST`). So "one tap" is really one tap in the email plus one on the page.
3. **Watch the 100-a-day cap.** Sent and received emails both count, and sign-in emails probably share the same cap. One full round (33 sent, 33 replies, 33 confirmations) is 99.

## Suggested shape

1. Send one batch of up to 33 individual emails. Each has the Player's own answer link and its own `Reply-To`, such as `r-<token>@<receiving subdomain>`.
2. The link opens a page naming the Player and the question, with that answer preselected. A button saves it.
3. A plain reply arrives by webhook. Code finds the Player and question from the token and checks the sender. An LLM then turns the text into structured answers.
4. Anything unclear goes to a person or back to the Player, not into the record.

This shape is inference; the facts behind it follow.

## Receiving replies

- **Any address works.** Once a domain has the receiving MX record, Resend receives mail for any address at it. [Receiving][recv]
- **DNS.** An already verified sending domain needs only the receiving toggle and one extra MX record. [Custom receiving domains][recv-dom] If the domain already has MX records, Resend recommends a subdomain; its MX must have the lowest priority value to get mail. [Same page][recv-dom]
- **Which domain.** Either `login.opencaddie.app` or a new subdomain would work. Resend recommends separate subdomains to separate purposes and sending reputation. [Domains][domains] Inference: use a new one, so a complaint about Club email can't hurt sign-in email. Free allows 3 verified domains. [Quotas][quota]
- **No DNS option for testing.** Each account has a `<id>.resend.app` receiving address. [Receiving][recv]
- **Webhook.** `email.received` carries metadata only. The body and headers need a second API call. [email.received][received]
- **Webhook limits.** Free includes 1 webhook endpoint. [Pricing][pricing] Delivery is at least once and unordered; dedupe on `svix-id`. [Create a webhook][wh-create] Retries run at 5 s, 5 min, 30 min, 2 h, 5 h, 10 h and 10 h, and an endpoint that keeps failing is disabled. [Retries][retries] Verify the signature against the raw request body. [Verify][verify]
- **API key.** Resend's own agent skill says reading Inbox mail or registering webhooks needs a full-access key; a sending-only key gets a 401. [Agent inbox skill source][skill-src] Unverified: the same for plain Receiving, though it seems likely, and which kind of key the app has now.
- **Retention.** Resend keeps email data 30 days. [Quotas][quota] Store what we need ourselves.

### Matching a reply to its Player and question

| Signal                       | Use                              | Limit                                                                          |
| ---------------------------- | -------------------------------- | ------------------------------------------------------------------------------ |
| Unique `Reply-To` token      | Primary key: Player and question | Forwarding or copying shares it. A Player who starts a new email loses it      |
| `From` address               | Check against the Player's email | Can be spoofed, or be the Player's other address                               |
| `In-Reply-To` / `References` | Fallback to the original message | RFC 5322 says replies SHOULD carry them, not MUST ([RFC 5322 §3.6.4][rfc5322]) |

- The send and batch APIs accept a reply-to per email. [Batch API][batch-api]
- The retrieve endpoint returns `authentication`: SPF, DKIM and DMARC results from the receiving server, which the sender can't forge. [Retrieve received email][retrieve] Inference: accept automatically when the token is valid, `From` matches the Player and DMARC passes; otherwise send it to review. DMARC can be `gray` when the sender's domain has no usable record, so `gray` isn't proof of a fake.
- No documented Resend feature strips quoted text, and the docs' search found none. Our code or prompt must ignore the quoted original, which contains every answer choice.
- Out-of-office replies SHOULD carry `Auto-Submitted: auto-replied`. [RFC 3834 §3.1.7][rfc3834] Skip those before the LLM sees them.

## Agent features

| Option                            | What it does                                                                                                                | Fit                                                                                                                        |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| **Receiving + our own LLM call**  | Webhook, fetch the text, extract answers                                                                                    | **Best.** The app already does structured extraction with the AI SDK (`src/modules/rounds/lib/scorecard-import/parser.ts`) |
| **[Inboxes][inboxes]**            | Resend stores and threads mail for one address; 3 free on every plan ([Quotas][quota])                                      | Useful if a person wants to read the replies. Two gaps below                                                               |
| **[Built-in Inbox agent][agent]** | Follows up to 4,000 characters of instructions. Can label, assign, archive, mark spam, trash, and draft replies or forwards | Never sends, and has no action for calling our app or returning structured answers                                         |
| **[Chat SDK adapter][chat]**      | Threads email into Vercel's Chat SDK, on Receiving or an Inbox                                                              | More than one question and answer needs                                                                                    |
| **[MCP server][mcp]**             | Lets an agent client read and send mail, manage inboxes                                                                     | For operating Resend, not for this flow                                                                                    |

Inbox gaps:

- An Inbox is one fixed address ([Inboxes][inboxes]) and can't be created with a `+` in it ([Create Inbox][create-inbox], [skill source][skill-src]). Inference: no per-email reply addresses there, only thread matching. Unverified: whether mail to `inbox+token@` would still arrive.
- The documented Inbox email response has no `authentication` field. [Retrieve thread email][thread-email]

**Safety.** Anyone can email the address, so replies are untrusted text. Resend recommends a strict sender allowlist where senders are known. [Agent inbox skill][skill] Inference: code, not the LLM, decides whose answer it is; the LLM gets no tools and returns only choices from the question's fixed list.

## Sending to the Club

- **Batch:** up to 100 different emails in one request, no attachments. One invalid email fails the whole request. [Batch][batch] It counts as one request against 10 per second. [Quotas][quota]
- **Retries:** an `Idempotency-Key` stops a repeated batch from sending twice, for 24 hours. [Idempotency][idem]
- **Broadcasts:** don't count against the email quota ([Pricing][pricing]) and handle unsubscribes. But contact placeholders are documented for the body only, not `reply_to`. [Create Broadcast][broadcast] Inference: no per-Player reply address, so batch fits better.
- **Click tracking:** leave it off. It rewrites every link and records a click when the link is requested. [Tracking][tracking] Never treat `email.clicked` as an answer.

## Free-plan limits

100 emails a day and 3,000 a month, sent plus received; each recipient counts as one. The day resets at midnight UTC. [Quotas][quota]

| For 33 Players                        | Emails |
| ------------------------------------- | ------ |
| One send                              | 33     |
| One send, everyone replies by email   | 66     |
| The same, plus a confirmation to each | 99     |
| Four such rounds in a month           | 396    |

- **The month is easy; one day can be tight.** Taps on the page cost nothing, so only written replies add to the count.
- **Over the cap, sends fail** with a 429, and Resend neither queues nor retries them. [Quotas][quota] If sign-in uses the same Resend team, Players couldn't get sign-in emails until midnight UTC. Unverified: whether it does, and today's volume.
- **Over the cap, received mail is stored but unreadable:** the API returns `email_above_quota`, 403, and suggests upgrading. [Errors][errors] Unverified: whether it becomes readable after the reset, or whether the webhook still fires.
- **Ways out:** send on separate days, confirm on the page instead of by email, or pay for Pro at $20 a month, which has no daily cap. [Pricing doc][pricing-doc] A second free account to dodge the cap is against Resend's policy. [Acceptable use][aup]
- **Growth:** the cap is for the whole team, so a second Club sharing a day would likely break it.

## Unsubscribe duties

- **Resend's rules are the strictest that apply.** All recipients must have explicitly opted in. Any bulk send must include a valid address and company name, say why the person is getting it, and offer an easy opt-out honored within 7 days. [Acceptable use][aup]
- **Is this bulk?** Resend exempts transactional email but says to treat relationship-building email as marketing. [Unsubscribe link][unsub-kb] The policy doesn't define "bulk". Inference: a Club-wide question is closer to bulk, so include all of it.
- **US law:** CAN-SPAM covers email whose primary purpose is advertising or promoting a commercial product or service. [FTC][ftc] Inference: asking members which days they can play probably isn't that. Not legal advice.
- **Gmail:** one-click unsubscribe is required for marketing and subscribed mail from senders of more than 5,000 a day. [Gmail][gmail] We are far below that.
- **How:** Resend doesn't manage opt-outs for API sends. Add a visible link plus `List-Unsubscribe` and `List-Unsubscribe-Post`, and store the choice ourselves. [Add unsubscribe][unsub] Opting out must not stop sign-in email.
- **Complaint rate** must stay under 0.08%. [Acceptable use][aup] Inference: at this volume one "spam" click exceeds it. How Resend treats very small senders is unverified.

## One-tap links without sign-in

### Scanners open links

- Microsoft Defender can hold a message until its URLs are scanned, and can test links before delivery. [Safe Links][safelinks], [Defender reports][defender]
- Barracuda says verifying links "requires those links to be 'clicked'", and that exempting its IP addresses no longer prevents it. [Barracuda][barracuda]
- RFC 8058 says a sender has no mechanical way to tell an automatic fetch from a person's. [RFC 8058 §1][rfc8058]
- HTTP requires that an unsafe action not run on a `GET`. [RFC 9110 §9.2.1][rfc9110]

What to do (inference unless cited):

- **`GET` shows, `POST` saves.** Supabase recommends the same shape for its sign-in links: a page with a button the user must click. [Supabase][supabase]
- **Don't auto-submit with JavaScript.** Scanners may run it: Stytch says they look for links that execute malicious scripts. [Stytch][stytch]
- **Don't filter by user agent or IP address** as the main defense, given the Barracuda and RFC 8058 points above.
- **Don't make the link single-use on open,** or a scan would break it for the Player.
- **Unverified:** that no scanner ever presses a button. Descope says they "typically won't". [Descope][descope] Keeping answers easy to change covers the rest.
- **One-click unsubscribe is the exception.** Its `POST` must work without a confirmation page, and mail providers must not send it without user consent. [RFC 8058 §3][rfc8058]

### Forwarded emails

A link that works without sign-in works for whoever holds it. That can't be fully prevented without sign-in, only made harmless (all inference):

- The page says whose answer it is, with a "Not you?" way out.
- The token is random, covers one Player and one question, expires when the question closes, and never signs anyone in.
- The latest answer wins, and the Player can change it. The page shows the current answer.
- If a signed-in user opens another Player's link, warn them.
- A written reply whose `From` doesn't match the token's Player goes to review.
- For a vote that also commits someone to play, consider a confirmation email to the Player, at one quota unit each.

### A true single action

A `mailto:` link can prefill a reply for each answer. Opening it only starts a draft; the person still has to press send. [RFC 6068][rfc6068] Scanners can't record an answer this way, but each answer costs a quota unit and depends on the device having a mail app set up. Worth prototyping beside the page.

## Unverified

- Current Resend plan, usage, domain count, key permissions, and the DNS on `login.opencaddie.app`. These need the dashboard or DNS.
- What a batch does when it is larger than the day's remaining quota: all fail, or some send.
- Whether over-cap received mail becomes readable later.
- Which mail providers the Club's Players use, and so how many scanners they'd meet.
- Whether consumer Gmail, Yahoo or iCloud open links before delivery. No primary source found.
- Whether common mail apps always reply to the `Reply-To` address. Expected, not tested.

[recv]: https://resend.com/docs/dashboard/receiving/introduction
[recv-dom]: https://resend.com/docs/dashboard/receiving/custom-domains
[domains]: https://resend.com/docs/dashboard/domains/introduction
[quota]: https://resend.com/docs/knowledge-base/account-quotas-and-limits
[pricing]: https://resend.com/pricing
[pricing-doc]: https://resend.com/docs/knowledge-base/what-is-resend-pricing
[received]: https://resend.com/docs/webhooks/emails/received
[wh-create]: https://resend.com/docs/webhooks/create-webhook
[retries]: https://resend.com/docs/webhooks/retries-and-replays
[verify]: https://resend.com/docs/webhooks/verify-webhooks-requests
[retrieve]: https://resend.com/docs/api-reference/emails/retrieve-received-email
[inboxes]: https://resend.com/docs/dashboard/inboxes/introduction
[agent]: https://resend.com/docs/guides/inboxes/agent
[create-inbox]: https://resend.com/docs/api-reference/inboxes/create-inbox
[thread-email]: https://resend.com/docs/api-reference/inboxes/get-thread-email
[chat]: https://resend.com/docs/chat-sdk
[mcp]: https://resend.com/docs/mcp-server
[skill]: https://resend.com/docs/agent-email-inbox-skill
[skill-src]: https://github.com/resend/resend-skills/blob/main/skills/agent-email-inbox/SKILL.md
[batch]: https://resend.com/docs/dashboard/emails/batch-sending
[batch-api]: https://resend.com/docs/api-reference/emails/send-batch-emails
[idem]: https://resend.com/docs/dashboard/emails/idempotency-keys
[broadcast]: https://resend.com/docs/api-reference/broadcasts/create-broadcast
[tracking]: https://resend.com/docs/dashboard/domains/tracking
[errors]: https://resend.com/docs/api-reference/errors
[aup]: https://resend.com/legal/acceptable-use
[unsub-kb]: https://resend.com/docs/knowledge-base/should-i-add-an-unsubscribe-link
[unsub]: https://resend.com/docs/dashboard/emails/add-unsubscribe-to-transactional-emails
[ftc]: https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business
[gmail]: https://support.google.com/a/answer/81126
[safelinks]: https://learn.microsoft.com/en-us/defender-office-365/safe-links-about
[defender]: https://learn.microsoft.com/en-us/defender-office-365/reports-defender-for-office-365
[barracuda]: https://campus.barracuda.com/doc/498468311
[supabase]: https://supabase.com/docs/guides/troubleshooting/pkce-flow-errors-cannot-parse-response-or-zgotmplz-in-magic-link-emails-433665
[stytch]: https://stytch.com/docs/consumer-auth/authentication/magic-links/overview
[descope]: https://docs.descope.com/flows/use-cases/email-scanner
[rfc5322]: https://www.rfc-editor.org/rfc/rfc5322#section-3.6.4
[rfc3834]: https://www.rfc-editor.org/rfc/rfc3834#section-3.1.7
[rfc6068]: https://www.rfc-editor.org/rfc/rfc6068
[rfc8058]: https://www.rfc-editor.org/rfc/rfc8058
[rfc9110]: https://www.rfc-editor.org/rfc/rfc9110#section-9.2.1
