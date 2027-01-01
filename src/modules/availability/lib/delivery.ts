import { z } from "zod";

const BATCH_URL = "https://api.resend.com/emails/batch";
const BATCH_LIMIT = 100;

const BatchAnswer = z.object({
  data: z.array(z.object({ id: z.string() })),
  errors: z
    .array(z.object({ index: z.number(), message: z.string() }))
    .optional(),
});
const BatchRefusal = z.object({ message: z.string() });

type Email = {
  from: string;
  to: string;
  reply_to: string;
  subject: string;
  text: string;
  html: string;
};
type Addressed = { playerId: string; email: Email };
type Delivery = {
  accepted: { playerId: string; resendId: string }[];
  refusal: string | null;
};

export async function deliver(emails: Addressed[]): Promise<Delivery> {
  if (process.env.VERCEL_ENV !== "production") return logInstead(emails);

  const accepted: Delivery["accepted"] = [];
  const refusals = new Set<string>();
  for (let start = 0; start < emails.length; start += BATCH_LIMIT) {
    const delivery = await postBatch(emails.slice(start, start + BATCH_LIMIT));
    accepted.push(...delivery.accepted);
    if (delivery.refusal) refusals.add(delivery.refusal);
  }
  return {
    accepted,
    refusal: refusals.size > 0 ? [...refusals].join(" ") : null,
  };
}

async function postBatch(batch: Addressed[]): Promise<Delivery> {
  let response: Response;
  try {
    response = await fetch(BATCH_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.AUTH_RESEND_KEY}`,
        "Content-Type": "application/json",
        "x-batch-validation": "permissive",
      },
      body: JSON.stringify(batch.map(({ email }) => email)),
    });
  } catch (error) {
    console.error(error);
    return { accepted: [], refusal: "We couldn't reach Resend." };
  }
  if (!response.ok)
    return {
      accepted: [],
      refusal: resendsError(refusalIn(await response.text())),
    };

  const answer = BatchAnswer.safeParse(await response.json().catch(() => null));
  if (!answer.success) {
    console.error(answer.error);
    return {
      accepted: [],
      refusal:
        "We couldn't read Resend's answer, so these emails may have arrived.",
    };
  }
  const { data, errors = [] } = answer.data;
  const refused = new Set(errors.map(({ index }) => index));
  return {
    accepted: batch
      .filter((_, index) => !refused.has(index))
      .map(({ playerId }, index) => ({ playerId, resendId: data[index].id })),
    refusal:
      errors.length > 0
        ? resendsError(
            [...new Set(errors.map(({ message }) => message))].join(" "),
          )
        : null,
  };
}

function resendsError(message: string) {
  return `Resend's error: ${message}`;
}

function refusalIn(body: string): string {
  try {
    return BatchRefusal.parse(JSON.parse(body)).message;
  } catch {
    return body;
  }
}

function logInstead(emails: Addressed[]): Delivery {
  for (const { email } of emails)
    console.log(
      `Not sent, outside production:\nFrom: ${email.from}\nTo: ${email.to}\nReply-To: ${email.reply_to}\nSubject: ${email.subject}\n\n${email.text}`,
    );
  return {
    accepted: emails.map(({ playerId }) => ({
      playerId,
      resendId: `not-sent-${crypto.randomUUID()}`,
    })),
    refusal: null,
  };
}
