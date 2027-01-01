// Passwordless sign-in: an emailed single-use link starts a session.
// Hand-written because every visit may hit a cold Worker, and the free plan
// allows 10 ms of CPU per request. Only hashes of tokens are stored.
import { env } from "cloudflare:workers";
import { redirect } from "react-router";
import { sendEmails, signInEmail } from "./email.server";

const MINUTE = 60;
const DAY = 24 * 60 * MINUTE;
const LINK_LIFETIME = 10 * MINUTE;
const SESSION_LIFETIME = 30 * DAY;
const MAX_LINKS_PER_EMAIL = 3;
const MAX_LINKS_PER_IP = 10;
// Resend sends 100 emails a day for free. This keeps some of them for other email.
const MAX_UNUSED_LINKS_PER_DAY = 60;

export type Player = { id: number; email: string; gamemaster: boolean };

const now = () => Math.floor(Date.now() / 1000);
const normalize = (email: string) => email.trim().toLowerCase();
const isGamemaster = (email: string) => email === normalize(env.GM_EMAIL);

function newToken() {
  return toHex(crypto.getRandomValues(new Uint8Array(32)));
}

async function hash(token: string) {
  return toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token))));
}

function toHex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function requestLink(
  request: Request,
  rawEmail: string,
  next: string | null,
): Promise<"ok" | "invalid" | "limited" | "failed"> {
  const email = normalize(rawEmail);
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "invalid";

  const ip = request.headers.get("cf-connecting-ip") ?? "local";
  const time = now();
  const token = newToken();
  const tokenHash = await hash(token);
  // Expired links stay for a day, to count towards the daily limit.
  // The limits are part of the insert, so parallel requests cannot pass them.
  const [, inserted] = await env.DB.batch([
    env.DB.prepare("DELETE FROM sign_in_links WHERE expires_at <= ?").bind(time - DAY),
    env.DB.prepare(
      `INSERT INTO sign_in_links (token_hash, email, ip, expires_at)
       SELECT ?1, ?2, ?3, ?4
       WHERE (SELECT count(*) FROM sign_in_links WHERE email = ?2 AND expires_at > ?7) < ?5
         AND (SELECT count(*) FROM sign_in_links WHERE ip = ?3 AND expires_at > ?7) < ?6
         AND (SELECT count(*) FROM sign_in_links) < ?8`,
    ).bind(
      tokenHash,
      email,
      ip,
      time + LINK_LIFETIME,
      MAX_LINKS_PER_EMAIL,
      MAX_LINKS_PER_IP,
      time,
      MAX_UNUSED_LINKS_PER_DAY,
    ),
  ]);
  if (!inserted.meta.changes) return "limited";

  const url = new URL("/sign-in/confirm", request.url);
  url.searchParams.set("token", token);
  if (next) url.searchParams.set("next", next);
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey) {
    // As on your own computer.
    console.log(`Sign-in link: ${url}`);
    return "ok";
  }
  if (await sendEmails(apiKey, [signInEmail(email, url.href)])) return "ok";
  // A link nobody received should not count towards the limits.
  await env.DB.prepare("DELETE FROM sign_in_links WHERE token_hash = ?").bind(tokenHash).run();
  return "failed";
}

/** Uses up the link. Returns the session cookie, or null if the link is no longer good. */
export async function confirmLink(request: Request, token: string): Promise<string | null> {
  const time = now();
  // DELETE ... RETURNING makes the link single-use even if it is opened twice at once.
  const link = await env.DB.prepare("DELETE FROM sign_in_links WHERE token_hash = ? AND expires_at > ? RETURNING email")
    .bind(await hash(token), time)
    .first<{ email: string }>();
  if (!link) return null;

  const session = newToken();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO players (email, created_at) VALUES (?, ?) ON CONFLICT (email) DO NOTHING").bind(
      link.email,
      time,
    ),
    env.DB.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(time),
    env.DB.prepare(
      "INSERT INTO sessions (token_hash, player_id, expires_at) SELECT ?, id, ? FROM players WHERE email = ?",
    ).bind(await hash(session), time + SESSION_LIFETIME, link.email),
  ]);
  return cookie(request, session, SESSION_LIFETIME);
}

export async function getPlayer(request: Request): Promise<Player | null> {
  const token = readCookie(request);
  if (!token) return null;
  const player = await env.DB.prepare(
    `SELECT players.id, players.email FROM sessions JOIN players ON players.id = sessions.player_id
     WHERE sessions.token_hash = ? AND sessions.expires_at > ?`,
  )
    .bind(await hash(token), now())
    .first<{ id: number; email: string }>();
  return player && { ...player, gamemaster: isGamemaster(player.email) };
}

/** Ends the session on the server and returns a cookie that clears the browser's copy. */
export async function signOut(request: Request) {
  const token = readCookie(request);
  if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await hash(token)).run();
  return cookie(request, "", 0);
}

// __Host- cookies need HTTPS, which local development does not have.
const isSecure = (request: Request) => new URL(request.url).protocol === "https:";
const cookieName = (request: Request) => (isSecure(request) ? "__Host-session" : "session");

function cookie(request: Request, value: string, maxAge: number) {
  const secure = isSecure(request) ? "; Secure" : "";
  return `${cookieName(request)}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure}`;
}

function readCookie(request: Request) {
  const prefix = `${cookieName(request)}=`;
  const pair = request.headers.get("cookie")?.split(/;\s*/).find((item) => item.startsWith(prefix));
  return pair?.slice(prefix.length) || null;
}

/** Call first in every loader and action that needs a signed-in player. */
export async function requirePlayer(request: Request) {
  const player = await getPlayer(request);
  if (!player) throw redirect("/sign-in");
  return player;
}

/** Call first in every admin loader and action. Other players get the same 404 as a missing page. */
export async function requireGamemaster(request: Request) {
  const player = await requirePlayer(request);
  if (!player.gamemaster) throw new Response(null, { status: 404 });
  return player;
}
