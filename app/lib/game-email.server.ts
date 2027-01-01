// The emails that players get about a game.
import { writeEmail, type Email } from "./email.server.ts";
import type { Game } from "./games.server.ts";
import { dateLabels } from "./games.ts";
import type { Contact } from "./signups.server.ts";
import { formatHours, formatTime } from "./time.ts";

export type News = "confirmed" | "waitlisted" | "promoted" | "opened" | "rescheduled" | "cancelled";

export function gameEmail(news: News, game: Game, player: Contact, origin: string): Email {
  const { title } = game;
  const details = [dates(game), `Where: ${game.location || "not set yet. It will be on the game page."}`];
  const change = "If you can no longer make it, withdraw on the game page so someone else can have the seat.";
  const content: Record<News, { subject: string; paragraphs: string[] }> = {
    confirmed: { subject: `You have a seat: ${title}`, paragraphs: [`Your seat in ${title} is saved.`, ...details, change] },
    waitlisted: {
      subject: `You are on the waitlist: ${title}`,
      paragraphs: [
        `${title} is full, so you are on the waitlist. If a seat opens up, it goes to the first person waiting and you get an email.`,
        dates(game),
      ],
    },
    promoted: {
      subject: `A seat opened up: ${title}`,
      paragraphs: [`You were on the waitlist for ${title}, and now you have a seat.`, ...details, change],
    },
    opened: {
      subject: `Sign-up is open: ${title}`,
      paragraphs: [`You showed interest in ${title}. Sign-up is now open, and seats go to whoever signs up first.`, dates(game)],
    },
    rescheduled: {
      subject: `New date or time: ${title}`,
      paragraphs: [`The schedule of ${title} has changed. You still have your seat.`, ...details, change],
    },
    cancelled: { subject: `Cancelled: ${title}`, paragraphs: [`Khalid has cancelled ${title}.`, dates(game)] },
  };
  const { subject, paragraphs } = content[news];
  return writeEmail(player.email, subject, {
    paragraphs: [`Hi ${player.name || "there"},`, ...paragraphs.filter(Boolean)],
    button: news === "opened" ? "View and sign up" : "View game",
    url: `${origin}/games/${game.id}`,
    footer: `You got this because you ${news === "opened" ? "showed interest in" : "signed up for"} this game.`,
  });
}

function dates({ sessions }: Game) {
  const [first] = sessions;
  if (!first) return "";
  if (sessions.length === 1) return `When: ${formatTime(first.starts_at)} (${formatHours(first.starts_at, first.minutes)})`;
  return `When: ${formatHours(first.starts_at, first.minutes)}, starting ${formatTime(first.starts_at)}\nDates: ${dateLabels(sessions).join("; ")}`;
}
