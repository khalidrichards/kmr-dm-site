import assert from "node:assert/strict";
import { test } from "node:test";
import { sendEmails, signInEmail } from "../app/lib/email.server.ts";
import { readProfileForm } from "../app/lib/profiles.ts";
import { deletePlayer, getProfile, listPlayers, saveProfile } from "../app/lib/profiles.server.ts";
import { testDatabase } from "./d1.ts";

function form(changes: Record<string, string> = {}) {
  const data = new FormData();
  const fields = { name: " Sam ", pronouns: "she/they", bio: "", experience: "new", place: "anywhere", ...changes };
  for (const [name, value] of Object.entries(fields)) data.append(name, value);
  return data;
}

test("a profile needs a name, an experience level and a place", () => {
  const { problems } = readProfileForm(new FormData());
  assert.equal(problems?.length, 3);
  assert.equal(readProfileForm(form({ place: "the moon" })).problems?.length, 1);
  assert.equal(readProfileForm(form({ bio: "x".repeat(1001) })).problems?.length, 1);
});

test("game emails are off unless the box is ticked", () => {
  assert.equal(readProfileForm(form()).profile?.wants_game_emails, 0);
  assert.equal(readProfileForm(form({ wants_game_emails: "on" })).profile?.wants_game_emails, 1);
});

test("saving a profile changes only that player", async () => {
  const db = testDatabase();
  await db.prepare("INSERT INTO players (email, created_at) VALUES ('a@x.com', 1), ('b@x.com', 1)").run();
  const { profile } = readProfileForm(form());
  await saveProfile(db, 2, profile!);
  assert.deepEqual(await getProfile(db, 2), profile);
  assert.equal(profile!.name, "Sam");
  assert.equal((await getProfile(db, 1))!.name, "");
  assert.deepEqual((await listPlayers(db)).map((player) => player.email), ["b@x.com", "a@x.com"]);
});

test("deleting an account removes everything tied to it", async () => {
  const db = testDatabase();
  await db.prepare("INSERT INTO players (email, created_at) VALUES ('a@x.com', 1), ('b@x.com', 1)").run();
  await db.prepare("INSERT INTO sessions VALUES ('s', 1, 9), ('t', 2, 9)").run();
  await db.prepare("INSERT INTO sign_in_links VALUES ('l', 'a@x.com', '1.1.1.1', 9)").run();
  await db
    .prepare(
      `INSERT INTO games (title, kind, system, description, experience, content_warnings, cover_image_url, seats, location, created_at, updated_at)
       VALUES ('G', 'one-shot', '', '', 'any', '', '', 1, '', 1, 1)`,
    )
    .run();
  await db.prepare("INSERT INTO registrations (game_id, player_id, status, note, signed_up_at) VALUES (1, 1, 'confirmed', 'n', 1)").run();
  await db.prepare("INSERT INTO interests (game_id, player_id, note, created_at) VALUES (1, 1, 'n', 1)").run();
  await db.prepare("INSERT INTO announcements (audience, subject, message, created_at) VALUES ('news', 's', 'm', 1)").run();
  await db.prepare("INSERT INTO deliveries (announcement_id, player_id) VALUES (1, 1)").run();
  await deletePlayer(db, 1);
  for (const [table, left] of Object.entries({ players: 1, sessions: 1, sign_in_links: 0, registrations: 0, interests: 0, deliveries: 0 })) {
    assert.deepEqual(await db.prepare(`SELECT count(*) AS n FROM ${table}`).first(), { n: left }, table);
  }
});

test("email goes to Resend, and a refusal is reported", async (t) => {
  t.mock.method(console, "error", () => {});
  const email = signInEmail("sam@x.com", "https://site.example/sign-in/confirm?token=abc");
  const mock = t.mock.method(globalThis, "fetch", async () => new Response("{}"));
  assert.equal(await sendEmails("key", [email]), true);
  const [url, options] = mock.mock.calls[0].arguments as [string, RequestInit];
  assert.equal(url, "https://api.resend.com/emails/batch");
  assert.equal(new Headers(options.headers).get("authorization"), "Bearer key");
  const [body] = JSON.parse(String(options.body));
  assert.deepEqual(body.to, ["sam@x.com"]);
  assert.ok(body.text.includes("token=abc") && body.html.includes("token=abc"));
  mock.mock.mockImplementation(async () => new Response("no", { status: 403 }));
  assert.equal(await sendEmails("key", [email]), false);
  mock.mock.mockImplementation(async () => Promise.reject(new Error("offline")));
  assert.equal(await sendEmails("key", [email]), false);
});
