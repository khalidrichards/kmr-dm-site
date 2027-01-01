// Announcements: who gets them, sending them once, and unsubscribing.
import type { Audience, Draft } from "./announcements.ts";
import { sendEmails, writeEmail, type Email } from "./email.server.ts";
import type { Status } from "./games.ts";
import type { Contact } from "./signups.server.ts";

export type Announcement = Draft & {
  id: number;
  sent_at: number | null;
  game_title: string | null;
  game_status: Status | null;
};

const now = () => Math.floor(Date.now() / 1000);

// Player ids for the announcement ?1. They are looked up again for every send
// and retry, so someone who has left or unsubscribed since gets nothing.
const GAME = "(SELECT game_id FROM announcements WHERE id = ?1)";
const AUDIENCE_SQL: Record<Audience, string> = {
  news: "SELECT id FROM players WHERE wants_game_emails = 1",
  players: `SELECT player_id FROM registrations WHERE game_id = ${GAME} AND status <> 'withdrawn'`,
  // Anyone who signed up, even if they withdrew later, is past showing interest.
  interested: `SELECT player_id FROM interests WHERE game_id = ${GAME}
    AND player_id NOT IN (SELECT player_id FROM registrations WHERE game_id = ${GAME})`,
};

const SELECT = `SELECT announcements.id, audience, game_id, subject, message, sent_at,
  games.title AS game_title, games.status AS game_status
  FROM announcements LEFT JOIN games ON games.id = game_id`;

export const getAnnouncement = (db: D1Database, id: number) =>
  db.prepare(`${SELECT} WHERE announcements.id = ?`).bind(id).first<Announcement>();

export async function listAnnouncements(db: D1Database) {
  const { results } = await db.prepare(`${SELECT} ORDER BY sent_at IS NOT NULL, sent_at DESC, announcements.id DESC`).all<Announcement>();
  return results;
}

/** The games an announcement can be about. Drafts have no page to link to. */
export async function listAnnounceableGames(db: D1Database) {
  const { results } = await db
    .prepare("SELECT id, title FROM games WHERE status <> 'draft' ORDER BY id DESC")
    .all<{ id: number; title: string }>();
  return results;
}

export async function createAnnouncement(db: D1Database, draft: Draft) {
  const row = await db
    .prepare("INSERT INTO announcements (audience, game_id, subject, message, created_at) VALUES (?, ?, ?, ?, ?) RETURNING id")
    .bind(draft.audience, draft.game_id, draft.subject, draft.message, now())
    .first<{ id: number }>();
  return row!.id;
}

/** Returns false if it was already sent. */
export async function updateAnnouncement(db: D1Database, id: number, draft: Draft) {
  const { meta } = await db
    .prepare("UPDATE announcements SET audience = ?, game_id = ?, subject = ?, message = ? WHERE id = ? AND sent_at IS NULL")
    .bind(draft.audience, draft.game_id, draft.subject, draft.message, id)
    .run();
  return meta.changes > 0;
}

export const deleteAnnouncementDraft = (db: D1Database, id: number) =>
  db.prepare("DELETE FROM announcements WHERE id = ? AND sent_at IS NULL").bind(id).run();

/** Who a draft would go to right now. */
export async function listRecipients(db: D1Database, { id, audience }: Announcement) {
  const { results } = await db
    .prepare(
      `SELECT id, email, name FROM players WHERE id IN (${AUDIENCE_SQL[audience]})
         AND EXISTS (SELECT 1 FROM announcements WHERE id = ?1) ORDER BY name COLLATE NOCASE, id`,
    )
    .bind(id)
    .all<Contact>();
  return results;
}

/** Who a sent announcement was meant for. `reachable` is 0 for someone who has left or unsubscribed since. */
export async function listDeliveries(db: D1Database, { id, audience }: Announcement) {
  const { results } = await db
    .prepare(
      `SELECT players.id, email, name, token, sent_at, players.id IN (${AUDIENCE_SQL[audience]}) AS reachable
       FROM deliveries JOIN players ON players.id = player_id
       WHERE announcement_id = ?1 ORDER BY name COLLATE NOCASE, players.id`,
    )
    .bind(id)
    .all<Contact & { token: string; sent_at: number | null; reachable: 0 | 1 }>();
  return results;
}

/** Turns a draft into a sent announcement with its list of players. Only the first call returns true. */
export async function startSending(db: D1Database, { id, audience }: Announcement) {
  const [, claimed] = await db.batch([
    db
      .prepare(
        `INSERT INTO deliveries (announcement_id, player_id)
         SELECT ?1, id FROM players WHERE id IN (${AUDIENCE_SQL[audience]})
           AND EXISTS (SELECT 1 FROM announcements WHERE id = ?1 AND sent_at IS NULL)`,
      )
      .bind(id),
    db.prepare("UPDATE announcements SET sent_at = ? WHERE id = ? AND sent_at IS NULL").bind(now(), id),
  ]);
  return claimed.meta.changes > 0;
}

/**
 * Sends to everyone who has not had it yet. Resend takes all of the emails or none.
 * Without a key, as on your own computer, it only logs them.
 */
export async function deliver(db: D1Database, apiKey: string, announcement: Announcement, origin: string) {
  const waiting = (await listDeliveries(db, announcement)).filter((player) => !player.sent_at && player.reachable);
  if (waiting.length === 0) return true;
  const emails = waiting.map((player) => announcementEmail(announcement, player.email, origin, player.token));
  if (!apiKey) for (const email of emails) console.log(`Email to ${email.to}: ${email.subject}\n${email.text}`);
  // Resend ignores a repeat of the same emails for 24 hours. So if its answer
  // got lost, trying again does not send them twice.
  else if (!(await sendEmails(apiKey, emails, { once: true }))) return false;
  await db.batch(
    waiting.map((player) =>
      db
        .prepare("UPDATE deliveries SET sent_at = ? WHERE announcement_id = ? AND player_id = ?")
        .bind(now(), announcement.id, player.id),
    ),
  );
  return true;
}

/** Without a token, as in the preview and the test, a note stands in for the unsubscribe link. */
export function announcementEmail(announcement: Announcement, to: string, origin: string, token?: string): Email {
  const { audience, game_id, game_title, subject, message } = announcement;
  const reason = {
    news: "You got this because you asked for emails about new games.",
    players: `You got this because you signed up for ${game_title}. If you withdraw on the game page, these emails stop.`,
    interested: `You got this because you showed interest in ${game_title}.`,
  }[audience];
  const footer = `${reason} Replies to this address are not read.`;
  const canUnsubscribe = audience !== "players";
  return writeEmail(to, subject, {
    paragraphs: message.split(/\n{2,}/),
    button: game_id ? "View game" : "See all games",
    url: game_id ? `${origin}/games/${game_id}` : `${origin}/`,
    footer: canUnsubscribe && !token ? `${footer}\n(Each player gets their own unsubscribe link here.)` : footer,
    unsubscribeUrl: canUnsubscribe && token ? `${origin}/unsubscribe?token=${token}` : undefined,
  });
}

/** What an unsubscribe link is for, or null if it is not a real one. */
export const findUnsubscribe = (db: D1Database, token: string) =>
  db
    .prepare(
      `SELECT player_id, audience, game_id, games.title AS game_title FROM deliveries
       JOIN announcements ON announcements.id = announcement_id LEFT JOIN games ON games.id = game_id
       WHERE token = ? AND audience <> 'players'`,
    )
    .bind(token)
    .first<{ player_id: number; audience: Audience; game_id: number | null; game_title: string | null }>();

/** Stops the kind of email the link came in. Returns false if the link is not a real one. */
export async function unsubscribe(db: D1Database, token: string) {
  const link = await findUnsubscribe(db, token);
  if (!link) return false;
  await (link.audience === "news"
    ? db.prepare("UPDATE players SET wants_game_emails = 0 WHERE id = ?").bind(link.player_id)
    : db.prepare("DELETE FROM interests WHERE game_id = ? AND player_id = ?").bind(link.game_id, link.player_id)
  ).run();
  return true;
}
