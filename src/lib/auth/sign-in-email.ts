import { siteName } from "@/app/metadata";
import { SIGN_IN_CODE_MINUTES, SIGN_IN_LINK_HOURS } from "./lifetimes";

const SENDER = `${siteName} <auth@login.opencaddie.app>`;
const BRAND_GREEN = "#007a55";

const LIFETIMES = `The code lasts ${SIGN_IN_CODE_MINUTES} minutes. The link lasts ${SIGN_IN_LINK_HOURS} hours.`;

function escapeHtml(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function signInEmail(url: string, code: string) {
  const subject = `${code} is your ${siteName} code`;
  const html = `<body style="background:#f9f9f9">
<table width="100%" cellspacing="20" cellpadding="0" style="background:#fff;max-width:600px;margin:auto;border-radius:10px">
<tr><td align="center" style="font-size:22px;font-weight:bold;color:#222">${siteName}</td></tr>
<tr><td align="center" style="font-size:18px;color:#444">Enter this code on the sign-in page:</td></tr>
<tr><td align="center" style="font-size:40px;letter-spacing:8px;font-weight:bold;color:#222;font-family:monospace">${escapeHtml(code)}</td></tr>
<tr><td align="center" style="font-size:16px;color:#444">Or <a href="${escapeHtml(url)}" target="_blank" style="color:${BRAND_GREEN}">sign in with this link</a>.</td></tr>
<tr><td align="center" style="font-size:14px;color:#666">${LIFETIMES}</td></tr>
<tr><td align="center" style="font-size:14px;color:#666">If you did not request this email you can safely ignore it.</td></tr>
</table>
</body>`;
  return {
    subject,
    html,
    text: `Enter this code on the sign-in page: ${code}\n\nOr sign in with this link:\n${url}\n\n${LIFETIMES}\n\nIf you did not request this email you can safely ignore it.\n`,
  };
}

export async function sendSignInEmail({
  to,
  url,
  code,
}: {
  to: string;
  url: string;
  code: string;
}) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.AUTH_RESEND_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: SENDER, to, ...signInEmail(url, code) }),
  });
  if (!response.ok) {
    throw new Error(
      `Resend refused the sign-in email: ${await response.text()}`,
    );
  }
}
