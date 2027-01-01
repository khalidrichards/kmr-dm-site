// Interest, sign-ups and the waitlist. Every seat decision is one SQL statement
// or one transaction, so two players cannot take the same seat.
import type { Profile } from "./profiles.ts";

export type Seat = "confirmed" | "waitlisted";
export type Contact = { id: number; email: string; name: string };
type RosterRow = Contact & Pick<Profile, "pronouns" | "experience" | "place"> & { note: string; at: number };

const now = () => Math.floor(Date.now() / 1000);

export async function showInterest(db: D1Database, gameId: number, playerId: number, note: string) {
  const { meta } = await db
    .prepare(
      `INSERT INTO interests (game_id, player_id, note, created_at)
       SELECT id, ?2, ?3, ?4 FROM games WHERE id = ?1 AND status = 'gauging'
       ON CONFLICT (game_id, player_id) DO UPDATE SET note = excluded.note`,
    )
    .bind(gameId, playerId, note, now())
    .run();
  return meta.changes > 0;
}

export const dropInterest = (db: D1Database, gameId: number, playerId: number) =>
  db.prepare("DELETE FROM interests WHERE game_id = ? AND player_id = ?").bind(gameId, playerId).run();

/**
 * Takes a free seat, or joins the waitlist. Returns null if nothing changed.
 * Someone who withdrew gets a new row, and so goes to the end of the line.
 */
export async function signUp(db: D1Database, gameId: number, playerId: number, note: string): Promise<Seat | null> {
  const row = await db
    .prepare(
      `INSERT OR REPLACE INTO registrations (game_id, player_id, status, note, signed_up_at)
       SELECT games.id, ?2,
         CASE WHEN (SELECT count(*) FROM registrations WHERE game_id = ?1 AND status = 'confirmed') < seats
           AND NOT EXISTS (SELECT 1 FROM registrations WHERE game_id = ?1 AND status = 'waitlisted')
         THEN 'confirmed' ELSE 'waitlisted' END,
         ?3, ?4
       FROM games WHERE id = ?1 AND status = 'open'
         AND EXISTS (SELECT 1 FROM game_sessions WHERE game_id = ?1 AND starts_at > ?4)
         AND NOT EXISTS (SELECT 1 FROM registrations WHERE game_id = ?1 AND player_id = ?2 AND status <> 'withdrawn')
       RETURNING status`,
    )
    .bind(gameId, playerId, note, now())
    .first<{ status: Seat }>();
  return row?.status ?? null;
}

const fill = (db: D1Database, gameId: number) =>
  db
    .prepare(
      `UPDATE registrations SET status = 'confirmed' WHERE id IN (
         SELECT id FROM registrations
         WHERE game_id = ?1 AND status = 'waitlisted'
           AND EXISTS (SELECT 1 FROM games WHERE id = ?1 AND status IN ('open', 'closed'))
         ORDER BY id
         LIMIT max(0, (SELECT seats FROM games WHERE id = ?1)
           - (SELECT count(*) FROM registrations WHERE game_id = ?1 AND status = 'confirmed')))
       RETURNING player_id`,
    )
    .bind(gameId);

/** Gives free seats to the waitlist, first come first served. Returns who got one. */
export async function fillSeats(db: D1Database, gameId: number) {
  const { results } = await fill(db, gameId).all<{ player_id: number }>();
  return results.map((row) => row.player_id);
}

/** Gives up a player's place, and passes a freed seat on. Returns who got it. */
export async function withdraw(db: D1Database, gameId: number, playerId: number) {
  const [, filled] = await db.batch<{ player_id: number }>([
    db
      .prepare(
        `UPDATE registrations SET status = 'withdrawn'
         WHERE game_id = ?1 AND player_id = ?2 AND status <> 'withdrawn'
           AND EXISTS (SELECT 1 FROM games WHERE id = ?1 AND status IN ('open', 'closed'))`,
      )
      .bind(gameId, playerId),
    fill(db, gameId),
  ]);
  return filled.results.map((row) => row.player_id);
}

/** What one player has to do with a game. The location comes along only for a confirmed seat. */
export async function getStanding(db: D1Database, gameId: number, playerId: number) {
  const row = await db
    .prepare(
      `SELECT players.name <> '' AS has_profile,
         (SELECT status FROM registrations WHERE game_id = ?1 AND player_id = ?2 AND status <> 'withdrawn') AS seat,
         (SELECT note FROM interests WHERE game_id = ?1 AND player_id = ?2) AS interest,
         (SELECT location FROM games JOIN registrations ON game_id = games.id
          WHERE game_id = ?1 AND player_id = ?2 AND registrations.status = 'confirmed') AS location
       FROM players WHERE id = ?2`,
    )
    .bind(gameId, playerId)
    .first<{ has_profile: number; seat: Seat | null; interest: string | null; location: string | null }>();
  return row;
}

/** The games a player has a place in or showed interest in. */
export async function listMine(db: D1Database, playerId: number) {
  const { results } = await db
    .prepare(
      `SELECT games.id, title, games.status, seat FROM (
         SELECT game_id, status AS seat FROM registrations WHERE player_id = ?1 AND status <> 'withdrawn'
         UNION ALL
         SELECT game_id, 'interested' FROM interests WHERE player_id = ?1 AND NOT EXISTS (
           SELECT 1 FROM registrations WHERE game_id = interests.game_id AND player_id = ?1 AND status <> 'withdrawn')
       ) JOIN games ON games.id = game_id
       WHERE games.status NOT IN ('draft', 'finished', 'cancelled') ORDER BY games.id DESC`,
    )
    .bind(playerId)
    .all<{ id: number; title: string; status: string; seat: Seat | "interested" }>();
  return results;
}

/** Holds private details. Only the gamemaster may see it. */
export async function getRoster(db: D1Database, gameId: number) {
  const columns = "players.id, email, name, pronouns, experience, place, note";
  const [registered, interested] = await db.batch([
    db
      .prepare(
        `SELECT ${columns}, signed_up_at AS at, status FROM registrations JOIN players ON players.id = player_id
         WHERE game_id = ? ORDER BY registrations.id`,
      )
      .bind(gameId),
    db
      .prepare(
        `SELECT ${columns}, interests.created_at AS at FROM interests JOIN players ON players.id = player_id
         WHERE game_id = ?1 AND NOT EXISTS (
           SELECT 1 FROM registrations WHERE game_id = ?1 AND player_id = players.id AND status <> 'withdrawn')
         ORDER BY at`,
      )
      .bind(gameId),
  ]);
  const rows = registered.results as (RosterRow & { status: Seat | "withdrawn" })[];
  return {
    confirmed: rows.filter((row) => row.status === "confirmed"),
    waitlisted: rows.filter((row) => row.status === "waitlisted"),
    withdrawn: rows.filter((row) => row.status === "withdrawn"),
    interested: interested.results as RosterRow[],
  };
}

export type Roster = Awaited<ReturnType<typeof getRoster>>;

export async function getContacts(db: D1Database, playerIds: number[]) {
  if (playerIds.length === 0) return [];
  const { results } = await db
    .prepare(`SELECT id, email, name FROM players WHERE id IN (${playerIds.map(() => "?").join(", ")})`)
    .bind(...playerIds)
    .all<Contact>();
  return results;
}

/** Marks the interested players who have not heard that the game opened, and returns them. */
export async function takeInterestedToEmail(db: D1Database, gameId: number) {
  const { results } = await db
    .prepare(
      `UPDATE interests SET emailed_at = ?2 WHERE game_id = ?1 AND emailed_at IS NULL
         AND EXISTS (SELECT 1 FROM games WHERE id = ?1 AND status = 'open')
       RETURNING player_id`,
    )
    .bind(gameId, now())
    .all<{ player_id: number }>();
  return getContacts(
    db,
    results.map((row) => row.player_id),
  );
}
