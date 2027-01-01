// Sends email through Resend. The free plan allows 100 a day, and stops there without charging.
import { HOST, SITE_NAME } from "./site.ts";

// The domain has to be verified in Resend. Nobody reads replies to this address.
const FROM = `${SITE_NAME} <games@${HOST}>`;

export type Email = { to: string; subject: string; text: string; html: string; headers?: Record<string, string> };

/**
 * Returns false if Resend did not accept the emails. The reason goes to the site's private logs.
 * With `once`, Resend skips a repeat of exactly the same emails within 24 hours.
 */
export async function sendEmails(apiKey: string, emails: Email[], { once = false } = {}) {
  if (emails.length === 0) return true;
  const body = JSON.stringify(emails.map((email) => ({ ...email, from: FROM, to: [email.to] })));
  const headers: Record<string, string> = { authorization: `Bearer ${apiKey}`, "content-type": "application/json" };
  try {
    if (once) headers["idempotency-key"] = await hash(body);
    const response = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers,
      body,
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) return true;
    console.error(`Resend refused ${emails.length} email(s): ${response.status} ${await response.text()}`);
  } catch (error) {
    console.error("Resend could not be reached:", error);
  }
  return false;
}

async function hash(text: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

const escape = (text: string) =>
  text.replace(/[&<>"]/g, (character) => `&#${character.charCodeAt(0)};`).replaceAll("\n", "<br>");

/** Lays out a short email: paragraphs, one button, and a closing line. Takes plain text. */
export function writeEmail(
  to: string,
  subject: string,
  content: { paragraphs: string[]; button: string; url: string; footer: string; unsubscribeUrl?: string },
): Email {
  const { paragraphs, button, url, footer, unsubscribeUrl } = content;
  return {
    to,
    subject,
    // Mail apps use these to show their own unsubscribe button.
    ...(unsubscribeUrl && {
      headers: { "List-Unsubscribe": `<${unsubscribeUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    }),
    text: `${[...paragraphs, `${button}: ${url}`, footer, ...(unsubscribeUrl ? [`Unsubscribe: ${unsubscribeUrl}`] : [])].join("\n\n")}\n`,
    html: `<div style="font:16px/1.5 system-ui,sans-serif;color:#17181c;max-width:480px">
<p style="font-size:20px;font-weight:700">${escape(SITE_NAME)}</p>
${paragraphs.map((paragraph) => `<p>${escape(paragraph)}</p>`).join("\n")}
<p><a href="${escape(url)}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#b8124f;color:#fff;font-weight:600;text-decoration:none">${escape(button)}</a></p>
<p style="color:#5b5f68;font-size:14px">${escape(footer)}${unsubscribeUrl ? ` <a href="${escape(unsubscribeUrl)}" style="color:#5b5f68">Unsubscribe</a>` : ""}</p>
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
