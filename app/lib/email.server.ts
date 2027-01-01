// Sends email through Resend. The free plan allows 100 a day, and stops there without charging.
import { HOST, SITE_NAME } from "./site.ts";

// The domain has to be verified in Resend. Nobody reads replies to this address.
const FROM = `${SITE_NAME} <games@${HOST}>`;

export type Email = { to: string; subject: string; text: string; html: string };

/** Returns false if Resend did not accept the emails. The reason goes to the site's private logs. */
export async function sendEmails(apiKey: string, emails: Email[]) {
  if (emails.length === 0) return true;
  try {
    const response = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify(emails.map((email) => ({ ...email, from: FROM, to: [email.to] }))),
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) return true;
    console.error(`Resend refused ${emails.length} email(s): ${response.status} ${await response.text()}`);
  } catch (error) {
    console.error("Resend could not be reached:", error);
  }
  return false;
}

const escape = (text: string) =>
  text.replace(/[&<>"]/g, (character) => `&#${character.charCodeAt(0)};`).replaceAll("\n", "<br>");

/** Lays out a short email: paragraphs, one button, and a closing line. Takes plain text. */
export function writeEmail(
  to: string,
  subject: string,
  { paragraphs, button, url, footer }: { paragraphs: string[]; button: string; url: string; footer: string },
): Email {
  return {
    to,
    subject,
    text: `${[...paragraphs, `${button}: ${url}`, footer].join("\n\n")}\n`,
    html: `<div style="font:16px/1.5 system-ui,sans-serif;color:#17181c;max-width:480px">
<p style="font-size:20px;font-weight:700">${escape(SITE_NAME)}</p>
${paragraphs.map((paragraph) => `<p>${escape(paragraph)}</p>`).join("\n")}
<p><a href="${escape(url)}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#b8124f;color:#fff;font-weight:600;text-decoration:none">${escape(button)}</a></p>
<p style="color:#5b5f68;font-size:14px">${escape(footer)}</p>
</div>`,
  };
}

export const signInEmail = (to: string, url: string) =>
  writeEmail(to, `Sign in to ${SITE_NAME}`, {
    paragraphs: [`Use this link to sign in to ${SITE_NAME}. It works once, for 10 minutes.`],
    button: "Sign in",
    url,
    footer: "If you did not ask for this, ignore this email.",
  });
