// Reads and writes games. Anything for the public goes through listPublicGames
// or getPublicGame, which leave out drafts and the private location.
import { nextStatuses, problemsWith, STATUSES, type GameDetails, type Session, type Status } from "./games.ts";

export type Game = GameDetails & { id: number; status: Status };
export type PublicGame = Omit<Game, "location">;
export type GameSummary = Pick<Game, "id" | "title" | "kind" | "status" | "system" | "seats" | "cover_image_url"> & {
  next_session: number | null;
  session_count: number;
};

const PUBLIC_COLUMNS =
  "id, title, kind, status, system, description, experience, content_warnings, cover_image_url, seats";

const now = () => Math.floor(Date.now() / 1000);

async function summaries(db: D1Database, where: string) {
  const { results } = await db
    .prepare(
      `SELECT id, title, kind, status, system, seats, cover_image_url,
         (SELECT min(starts_at) FROM game_sessions WHERE game_id = games.id AND starts_at > ?) AS next_session,
         (SELECT count(*) FROM game_sessions WHERE game_id = games.id) AS session_count
       FROM games WHERE ${where}
       ORDER BY next_session IS NULL, next_session, id DESC`,
    )
    .bind(now())
    .all<GameSummary>();
  return results;
}

export const listAllGames = (db: D1Database) => summaries(db, "true");
export const listPublicGames = (db: D1Database) => summaries(db, "status <> 'draft'");

async function load<T>(db: D1Database, columns: string, where: string, id: number) {
  const [games, sessions] = await db.batch([
    db.prepare(`SELECT ${columns} FROM games WHERE id = ? AND ${where}`).bind(id),
    db.prepare("SELECT starts_at, minutes FROM game_sessions WHERE game_id = ? ORDER BY starts_at").bind(id),
  ]);
  const game = games.results[0];
  return game ? ({ ...(game as object), sessions: sessions.results as Session[] } as T) : null;
}

export const getGame = (db: D1Database, id: number) => load<Game>(db, `${PUBLIC_COLUMNS}, location`, "true", id);
export const getPublicGame = (db: D1Database, id: number) =>
  load<PublicGame>(db, PUBLIC_COLUMNS, "status <> 'draft'", id);

export async function createGame(db: D1Database, game: GameDetails) {
  const row = await db
    .prepare(
      `INSERT INTO games (title, kind, system, description, experience, content_warnings, cover_image_url, seats, location, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
    )
    .bind(...details(game), now(), now())
    .first<{ id: number }>();
  const { id } = row!;
  if (game.sessions.length > 0) await db.batch(addSessions(db, id, game.sessions));
  return id;
}

/** Saves the form over an existing game. Returns what is wrong, or an empty list. */
export async function updateGame(db: D1Database, current: Game, game: GameDetails) {
  const problems = problemsWith(current.status, game);
  if (problems.length > 0) {
    return [...problems, `Or change the status first: this one is "${STATUSES[current.status]}", which needs these.`];
  }
  // The batch is one transaction. The game itself goes last, because the
  // database checks there that an open game still has a date.
  await db.batch([
    db.prepare("DELETE FROM game_sessions WHERE game_id = ?").bind(current.id),
    ...addSessions(db, current.id, game.sessions),
    db
      .prepare(
        `UPDATE games SET title = ?, kind = ?, system = ?, description = ?, experience = ?, content_warnings = ?,
           cover_image_url = ?, seats = ?, location = ?, updated_at = ? WHERE id = ?`,
      )
      .bind(...details(game), now(), current.id),
  ]);
  return [];
}

export async function changeStatus(db: D1Database, game: Game, status: Status) {
  if (!nextStatuses(game.status).includes(status)) return ["That status change is not allowed. Reload the page and try again."];
  const problems = problemsWith(status, game);
  if (problems.length > 0) return problems;
  const { meta } = await db
    .prepare("UPDATE games SET status = ?, updated_at = ? WHERE id = ? AND status = ?")
    .bind(status, now(), game.id, game.status)
    .run();
  return meta.changes ? [] : ["The game changed in the meantime. Reload the page and try again."];
}

/** Only drafts can be deleted. Players may have seen anything else. */
export async function deleteDraft(db: D1Database, id: number) {
  const { meta } = await db.prepare("DELETE FROM games WHERE id = ? AND status = 'draft'").bind(id).run();
  return meta.changes > 0;
}

const details = (game: GameDetails) => [
  game.title,
  game.kind,
  game.system,
  game.description,
  game.experience,
  game.content_warnings,
  game.cover_image_url,
  game.seats,
  game.location,
];

const addSessions = (db: D1Database, id: number, sessions: Session[]) =>
  sessions.map((session) =>
    db
      .prepare("INSERT INTO game_sessions (game_id, starts_at, minutes) VALUES (?, ?, ?)")
      .bind(id, session.starts_at, session.minutes),
  );
