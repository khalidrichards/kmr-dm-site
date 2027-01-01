// What an announcement is, and the rules about it. Nothing here touches the database.
export const AUDIENCES = {
  news: "Everyone who wants emails about new games",
  players: "Players with a seat or on the waitlist of one game",
  interested: "Players who showed interest in one game",
} as const;
export const ANNOUNCEMENT_LIMITS = { subject: 150, message: 5000 };

export type Audience = keyof typeof AUDIENCES;
export type Draft = { audience: Audience; game_id: number | null; subject: string; message: string };

/** Reads the admin form. `games` are the ids it may be about. */
export function readAnnouncementForm(
  form: FormData,
  games: number[],
): { draft: Draft; problems: null } | { draft: null; problems: string[] } {
  const text = (name: string) => String(form.get(name) ?? "").trim();
  const problems: string[] = [];
  const audience = text("audience");
  const subject = text("subject").replace(/\s+/g, " ");
  const message = text("message").replaceAll("\r\n", "\n");
  const game_id = Number(text("game_id")) || null;
  if (!Object.hasOwn(AUDIENCES, audience)) problems.push("Choose who gets it.");
  else if (audience !== "news" && !game_id) problems.push("Choose the game, because only its players get this.");
  if (game_id && !games.includes(game_id)) problems.push("Choose a game from the list.");
  if (!subject) problems.push("Add a subject.");
  if (subject.length > ANNOUNCEMENT_LIMITS.subject) problems.push(`Keep the subject to ${ANNOUNCEMENT_LIMITS.subject} characters.`);
  if (!message) problems.push("Write a message.");
  if (message.length > ANNOUNCEMENT_LIMITS.message) problems.push(`Keep the message to ${ANNOUNCEMENT_LIMITS.message} characters.`);
  if (problems.length > 0) return { draft: null, problems };
  return { draft: { audience: audience as Audience, game_id, subject, message }, problems: null };
}
