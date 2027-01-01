import assert from "node:assert/strict";
import { test } from "node:test";
import { readAnnouncementForm, type Draft } from "../app/lib/announcements.ts";
import {
  announcementEmail,
  createAnnouncement,
  deliver,
  getAnnouncement,
  listDeliveries,
  listRecipients,
  startSending,
  unsubscribe,
  updateAnnouncement,
} from "../app/lib/announcements.server.ts";
import { testDatabase } from "./d1.ts";

const ORIGIN = "https://site.example";
const draft: Draft = { audience: "news", game_id: null, subject: "New <game>", message: "Hello.\n\n<b>Bye</b>" };

// Ann wants news, Bo has a seat, Cy is waiting, Di is interested, Ed withdrew.
async function setup(changes: Partial<Draft> = {}) {
  const db = testDatabase();
  for (const name of ["ann", "bo", "cy", "di", "ed"]) {
    await db.prepare("INSERT INTO players (email, name, created_at) VALUES (?, ?, 1)").bind(`${name}@x.com`, name).run();
  }
  await db.prepare("UPDATE players SET wants_game_emails = 1 WHERE name = 'ann'").run();
  await db
    .prepare(
      `INSERT INTO games (title, kind, status, system, description, experience, content_warnings, cover_image_url, seats, location, created_at, updated_at)
       VALUES ('Salt', 'one-shot', 'gauging', '', 'D', 'any', '', '', 1, 'SECRET', 1, 1)`,
    )
    .run();
  await db
    .prepare(
      `INSERT INTO registrations (game_id, player_id, status, note, signed_up_at)
       VALUES (1, 2, 'confirmed', '', 1), (1, 3, 'waitlisted', '', 1), (1, 5, 'withdrawn', '', 1)`,
    )
    .run();
  await db.prepare("INSERT INTO interests (game_id, player_id, note, created_at) VALUES (1, 2, '', 1), (1, 4, '', 1), (1, 5, '', 1)").run();
  const id = await createAnnouncement(db, { ...draft, ...changes });
  return { db, id, item: (await getAnnouncement(db, id))! };
}

const names = (players: { name: string }[]) => players.map((player) => player.name);

test("each audience reaches only its own players", async () => {
  for (const [audience, expected] of [
    ["news", ["ann"]],
    ["players", ["bo", "cy"]],
    ["interested", ["di"]],
  ] as const) {
    const { db, item } = await setup({ audience, game_id: 1 });
    assert.deepEqual(names(await listRecipients(db, item)), expected);
    assert.equal(await startSending(db, item), true);
    assert.deepEqual(names(await listDeliveries(db, item)), expected);
  }
});

test("an announcement goes out once, and a retry sends only what is missing", async (t) => {
  t.mock.method(console, "error", () => {});
  const { db, id, item } = await setup({ audience: "players", game_id: 1 });
  assert.equal(await startSending(db, item), true);
  assert.equal(await startSending(db, item), false);
  assert.equal(await updateAnnouncement(db, id, draft), false);

  const mock = t.mock.method(globalThis, "fetch", async () => new Response("no", { status: 500 }));
  assert.equal(await deliver(db, "key", item, ORIGIN), false);
  await db.prepare("UPDATE registrations SET status = 'withdrawn' WHERE player_id = 3").run();
  mock.mock.mockImplementation(async () => new Response("{}"));
  assert.equal(await deliver(db, "key", item, ORIGIN), true);
  assert.equal(await deliver(db, "key", item, ORIGIN), true);
  assert.equal(mock.mock.callCount(), 2);
  const [, options] = mock.mock.calls[1].arguments as [string, RequestInit];
  assert.deepEqual(JSON.parse(String(options.body)).map((email: { to: string[] }) => email.to), [["bo@x.com"]]);
  assert.match(new Headers(options.headers).get("idempotency-key")!, /^[0-9a-f]{64}$/);
  assert.deepEqual((await listDeliveries(db, item)).map((row) => row.sent_at !== null), [true, false]);
});

test("unsubscribing stops the kind of email the link came in", async () => {
  const news = await setup();
  await startSending(news.db, news.item);
  const [{ token }] = await listDeliveries(news.db, news.item);
  assert.equal(await unsubscribe(news.db, "nonsense"), false);
  assert.equal(await unsubscribe(news.db, token), true);
  assert.deepEqual(await listRecipients(news.db, news.item), []);

  const interested = await setup({ audience: "interested", game_id: 1 });
  await startSending(interested.db, interested.item);
  const [delivery] = await listDeliveries(interested.db, interested.item);
  assert.equal(await unsubscribe(interested.db, delivery.token), true);
  assert.deepEqual(await listRecipients(interested.db, interested.item), []);
});

test("the email escapes the message, and carries an unsubscribe link where there is one", async () => {
  const { item } = await setup();
  const email = announcementEmail(item, "ann@x.com", ORIGIN, "abc");
  assert.ok(!email.html.includes("<b>") && email.text.includes("<b>Bye</b>"));
  assert.ok(email.html.includes("/unsubscribe?token=abc") && email.text.includes("/unsubscribe?token=abc"));
  assert.equal(email.headers?.["List-Unsubscribe"], `<${ORIGIN}/unsubscribe?token=abc>`);
  const { item: toPlayers } = await setup({ audience: "players", game_id: 1 });
  const other = announcementEmail(toPlayers, "bo@x.com", ORIGIN, "abc");
  assert.equal(other.headers, undefined);
  assert.ok(!other.html.includes("unsubscribe") && !other.text.includes("SECRET"));
});

test("the form asks for a game when only its players get the email", () => {
  const form = new FormData();
  for (const [name, value] of Object.entries({ audience: "players", game_id: "", subject: "S", message: "M" })) form.set(name, value);
  assert.equal(readAnnouncementForm(form, [1]).problems?.length, 1);
  form.set("game_id", "9");
  assert.equal(readAnnouncementForm(form, [1]).problems?.length, 1);
  form.set("game_id", "1");
  assert.equal(readAnnouncementForm(form, [1]).draft?.game_id, 1);
  assert.equal(readAnnouncementForm(new FormData(), []).problems?.length, 3);
});
