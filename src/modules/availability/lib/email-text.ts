import { EMAIL_GREEN, escapeHtml } from "@/lib/email-html";
import { monthsOf } from "./days";

const ADDRESS = "availability@login.opencaddie.app";
const SPECIAL_IN_SENDER_NAME = /[()<>[\]:;@\\,."]/;

export function availabilityEmail({
  clubName,
  firstName,
  days,
  url,
  sender,
  isReminder,
}: {
  clubName: string;
  firstName: string | null;
  days: string[];
  url: string;
  sender: { name: string; email: string };
  isReminder: boolean;
}) {
  const months = monthsOf(
    days.map((day) => ({ day })),
    "or",
  );
  const subject = `Which days can you play in ${months}?`;
  const greeting = firstName?.trim() ? `Hi ${firstName.trim()},` : "Hi,";
  const question = `We're planning our next Tournament for a Saturday or Sunday in ${months}. Which days could you play?`;
  const reassurance =
    "You aren't signing up yet. This just helps us pick a day.";
  const help =
    "Trouble with the button? Reply with your days and I'll enter them for you.";
  const footer = `You're getting this because you play with ${clubName}. Don't want these? Reply and I'll stop them.`;

  return {
    from: `${senderName(clubName)} <${ADDRESS}>`,
    reply_to: sender.email,
    subject: isReminder ? `Reminder: ${subject}` : subject,
    text: `${[
      greeting,
      question,
      `Choose my days:\n${url}`,
      reassurance,
      help,
      sender.name,
      footer,
    ].join("\n\n")}\n`,
    html: `<body style="margin:0;padding:20px;background:#fff;font-family:Arial,sans-serif;font-size:18px;line-height:1.5;color:#222">
<div style="max-width:560px;margin:auto">
<p>${escapeHtml(greeting)}</p>
<p>${escapeHtml(question)}</p>
<p style="margin:28px 0"><a href="${escapeHtml(url)}" target="_blank" style="display:inline-block;padding:16px 28px;border-radius:10px;background:${EMAIL_GREEN};color:#fff;font-size:20px;font-weight:bold;text-decoration:none">Choose my days</a></p>
<p>${reassurance}</p>
<p>${help}</p>
<p>${escapeHtml(sender.name)}</p>
<p style="margin-top:32px;font-size:14px;color:#666">${escapeHtml(footer)}</p>
</div>
</body>`,
  };
}

function senderName(clubName: string) {
  const name = clubName.replaceAll(/\s+/g, " ");
  if (!SPECIAL_IN_SENDER_NAME.test(name)) return name;
  return `"${name.replaceAll(/["\\]/g, String.raw`\$&`)}"`;
}
