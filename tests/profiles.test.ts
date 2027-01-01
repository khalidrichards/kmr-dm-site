import assert from "node:assert/strict";
import { test } from "node:test";
import { sendEmails, signInEmail } from "../app/lib/email.server.ts";
import { readProfileForm } from "../app/lib/profiles.ts";
import { getProfile, listPlayers, saveProfile } from "../app/lib/profiles.server.ts";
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
