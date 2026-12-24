const SENDER = "auth@login.opencaddie.app";

function escapeHtml(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function signInEmail(url: string) {
  const host = new URL(url).host;
  const subject = `Sign in to ${host}`;
  const html = `<body style="background:#f9f9f9">
<table width="100%" cellspacing="20" cellpadding="0" style="background:#fff;max-width:600px;margin:auto;border-radius:10px">
<tr><td align="center" style="font-size:22px;color:#444">Sign in to <strong>${escapeHtml(host)}</strong></td></tr>
<tr><td align="center"><a href="${escapeHtml(url)}" target="_blank" style="font-size:18px;color:#fff;background:#346df1;text-decoration:none;border-radius:5px;padding:10px 20px;display:inline-block;font-weight:bold">Sign in</a></td></tr>
<tr><td align="center" style="font-size:16px;color:#444">If you did not request this email you can safely ignore it.</td></tr>
</table>
</body>`;
  return { subject, html, text: `${subject}\n${url}\n\n` };
}

export async function sendSignInEmail({
  to,
  url,
}: {
  to: string;
  url: string;
}) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.AUTH_RESEND_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: SENDER, to, ...signInEmail(url) }),
  });
  if (!response.ok) {
    throw new Error(
      `Resend refused the sign-in email: ${await response.text()}`,
    );
  }
}
