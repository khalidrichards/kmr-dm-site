import { env, waitUntil } from "cloudflare:workers";
import { sendEmails } from "./email.server";
import { gameEmail, type News } from "./game-email.server";
import type { Game } from "./games.server";
import type { Contact } from "./signups.server";

/** Emails players about a game after the page has answered. A failure is logged, and never undoes a sign-up. */
export function notify(request: Request, news: News, game: Game, players: Contact[]) {
  const { origin } = new URL(request.url);
  const emails = players.map((player) => gameEmail(news, game, player, origin));
  if (env.RESEND_API_KEY) waitUntil(sendEmails(env.RESEND_API_KEY, emails));
  else for (const email of emails) console.log(`Email to ${email.to}: ${email.subject}\n${email.text}`);
}
