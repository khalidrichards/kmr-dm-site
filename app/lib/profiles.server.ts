import type { Profile } from "./profiles.ts";

const COLUMNS = "name, pronouns, bio, experience, place, wants_game_emails";

export const getProfile = (db: D1Database, playerId: number) =>
  db.prepare(`SELECT ${COLUMNS} FROM players WHERE id = ?`).bind(playerId).first<Profile>();

export const saveProfile = (db: D1Database, playerId: number, profile: Profile) =>
  db
    .prepare(
      "UPDATE players SET name = ?, pronouns = ?, bio = ?, experience = ?, place = ?, wants_game_emails = ? WHERE id = ?",
    )
    .bind(
      profile.name,
      profile.pronouns,
      profile.bio,
      profile.experience,
      profile.place,
      profile.wants_game_emails,
      playerId,
    )
    .run();

/** Removes a player and everything tied to them. Give up their seats first, so the waitlist can move up. */
export const deletePlayer = (db: D1Database, playerId: number) =>
  db.batch([
    db.prepare("DELETE FROM sign_in_links WHERE email = (SELECT email FROM players WHERE id = ?)").bind(playerId),
    db.prepare("DELETE FROM players WHERE id = ?").bind(playerId),
  ]);

/** Holds private details. Only the gamemaster may see it. */
export async function listPlayers(db: D1Database) {
  const { results } = await db
    .prepare(`SELECT id, email, ${COLUMNS} FROM players ORDER BY name = '', name COLLATE NOCASE, email`)
    .all<Profile & { id: number; email: string }>();
  return results;
}
