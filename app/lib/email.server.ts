// Sends email through Resend. The free plan allows 100 a day, and stops there without charging.
import { SITE_NAME } from "./site.ts";

// The domain has to be verified in Resend. Nobody reads replies to this address.
const ADDRESS = "games@kmrgametable.com";

export type Email = { to: string; subject: string; text: string; html: string };

/** Returns false if the email was not accepted. The reason goes to the site's private logs. */
export async function sendEmail(apiKey: string, { to, subject, text, html }: Email) {
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ from: `${SITE_NAME} <${ADDRESS}>`, to: [to], subject, text, html }),
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) return true;
    console.error(`Resend refused an email: ${response.status} ${await response.text()}`);
  } catch (error) {
    console.error("Resend could not be reached:", error);
  }
  return false;
}

export function signInEmail(to: string, url: string): Email {
  return {
    to,
    subject: `Sign in to ${SITE_NAME}`,
    text: `Open this link to sign in to ${SITE_NAME}:\n\n${url}\n\nIt works once, for 10 minutes. If you did not ask for it, ignore this email.\n`,
    html: `<div style="font:16px/1.5 system-ui,sans-serif;color:#17181c;max-width:480px">
<p style="font-size:20px;font-weight:700">${SITE_NAME}</p>
<p>Press the button to sign in. It works once, for 10 minutes.</p>
<p><a href="${url}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#b8124f;color:#fff;font-weight:600;text-decoration:none">Sign in</a></p>
<p style="color:#5b5f68;font-size:14px">If you did not ask for this, ignore this email.</p>
</div>`,
  };
}
