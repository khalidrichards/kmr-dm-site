import assert from "node:assert/strict";
import { test } from "node:test";
import { writeEmail } from "../app/lib/email.server.ts";
import { gameEmail } from "../app/lib/game-email.server.ts";
import type { GameDetails } from "../app/lib/games.ts";
import { changeStatus, createGame, getGame, getPublicGame, listPublicGames, updateGame } from "../app/lib/games.server.ts";
import {
  dropInterest,
  fillSeats,
  getRoster,
  getStanding,
  listMine,
  showInterest,
  signUp,
  takeInterestedToEmail,
  withdraw,
} from "../app/lib/signups.server.ts";
import { safeNext } from "../app/lib/site.ts";
import { testDatabase } from "./d1.ts";

const details: GameDetails = {
  title: "Salt & Crown",
  kind: "one-shot",
  system: "5e",
  description: "Kings.",
  experience: "any",
  content_warnings: "",
  cover_image_url: "",
  seats: 2,
  location: "12 Secret St",
  sessions: [{ starts_at: 4_000_000_000, minutes: 180 }],
};

async function setup(status: "gauging" | "open" = "open", changes: Partial<GameDetails> = {}) {
  const db = testDatabase();
  for (const name of ["ann", "bo", "cy", "di"]) {
    await db.prepare("INSERT INTO players (email, name, created_at) VALUES (?, ?, 1)").bind(`${name}@x.com`, name).run();
  }
  const id = await createGame(db, { ...details, ...changes });
  assert.deepEqual(await changeStatus(db, (await getGame(db, id))!, status), []);
  return { db, id, game: async () => (await getGame(db, id))! };
}

test("seats fill up, then the waitlist moves up in order", async () => {
  const { db, id } = await setup();
  assert.deepEqual([await signUp(db, id, 1, ""), await signUp(db, id, 2, "")], ["confirmed", "confirmed"]);
  assert.deepEqual([await signUp(db, id, 3, ""), await signUp(db, id, 4, "")], ["waitlisted", "waitlisted"]);
  assert.equal(await signUp(db, id, 1, ""), null);
  assert.deepEqual(await withdraw(db, id, 1), [3]);
  assert.equal(await signUp(db, id, 1, "again"), "waitlisted");
  const roster = await getRoster(db, id);
  assert.deepEqual(roster.confirmed.map((player) => player.name), ["bo", "cy"]);
  assert.deepEqual(roster.waitlisted.map((player) => player.name), ["di", "ann"]);
  assert.equal((await getPublicGame(db, id))!.taken, 2);
  assert.deepEqual(await withdraw(db, id, 4), []);
});

test("the database refuses to overbook", async () => {
  const { db, id } = await setup("open", { seats: 1 });
  await signUp(db, id, 1, "");
  await signUp(db, id, 2, "");
  await assert.rejects(db.prepare("UPDATE registrations SET status = 'confirmed' WHERE player_id = 2").run(), /full/);
});

test("more seats let in the waitlist, and seats cannot drop below the players", async () => {
  const { db, id, game } = await setup();
  for (const player of [1, 2, 3]) await signUp(db, id, player, "");
  assert.equal((await updateGame(db, await game(), { ...details, seats: 1 })).length, 1);
  assert.deepEqual(await updateGame(db, await game(), { ...details, seats: 4 }), []);
  assert.deepEqual(await fillSeats(db, id), [3]);
});

test("sign-up needs an open game with a date ahead", async () => {
  const gauging = await setup("gauging");
  assert.equal(await signUp(gauging.db, gauging.id, 1, ""), null);
  const past = await setup("open", { sessions: [{ starts_at: 1000, minutes: 60 }] });
  assert.equal(await signUp(past.db, past.id, 1, ""), null);
});

test("interested players are emailed once when the game opens", async () => {
  const { db, id, game } = await setup("gauging");
  assert.equal(await showInterest(db, id, 1, "Fridays"), true);
  assert.equal(await showInterest(db, id, 1, "Saturdays"), true);
  await showInterest(db, id, 2, "");
  assert.equal((await listPublicGames(db))[0].interested, 2);
  await dropInterest(db, id, 2);
  assert.equal((await getPublicGame(db, id))!.interested, 1);
  assert.equal((await getRoster(db, id)).interested[0].note, "Saturdays");
  assert.deepEqual(await takeInterestedToEmail(db, id), []);
  await changeStatus(db, await game(), "open");
  assert.deepEqual((await takeInterestedToEmail(db, id)).map((player) => player.email), ["ann@x.com"]);
  assert.deepEqual(await takeInterestedToEmail(db, id), []);
  assert.equal(await showInterest(db, id, 3, ""), false);
  assert.deepEqual((await listMine(db, 1)).map((row) => row.seat), ["interested"]);
  await signUp(db, id, 1, "");
  assert.equal((await getRoster(db, id)).interested.length, 0);
  assert.deepEqual((await listMine(db, 1)).map((row) => row.seat), ["confirmed"]);
});

test("only a confirmed player gets the location", async () => {
  const { db, id } = await setup("open", { seats: 1 });
  await signUp(db, id, 1, "");
  await signUp(db, id, 2, "");
  assert.equal((await getStanding(db, id, 1))!.location, "12 Secret St");
  assert.equal((await getStanding(db, id, 2))!.location, null);
  assert.equal((await getStanding(db, id, 3))!.location, null);
  assert.ok(!JSON.stringify(await getPublicGame(db, id)).includes("Secret"));
});

test("a game with sign-ups cannot go back to gauging, and a redraft starts without players", async () => {
  const { db, id, game } = await setup();
  await signUp(db, id, 1, "");
  assert.equal((await changeStatus(db, await game(), "gauging")).length, 1);
  await changeStatus(db, await game(), "cancelled");
  assert.equal((await getRoster(db, id)).confirmed.length, 1);
  assert.deepEqual(await withdraw(db, id, 1), []);
  await changeStatus(db, await game(), "draft");
  assert.equal((await getRoster(db, id)).confirmed.length, 0);
});

test("emails give the location only with a seat, and escape what people typed", async () => {
  const { game } = await setup();
  const player = { id: 1, email: "ann@x.com", name: "<b>Ann</b>" };
  const write = async (news: Parameters<typeof gameEmail>[0]) => gameEmail(news, await game(), player, "https://s.example");
  assert.match((await write("confirmed")).text, /12 Secret St/);
  assert.match((await write("promoted")).text, /12 Secret St/);
  assert.match((await write("rescheduled")).text, /has changed[^]*When: [^]*12 Secret St/);
  for (const news of ["waitlisted", "opened", "cancelled"] as const) {
    assert.doesNotMatch((await write(news)).text, /Secret/);
  }
  const { html } = await write("confirmed");
  assert.ok(!html.includes("<b>Ann") && html.includes("https://s.example/games/1"));
  assert.ok(writeEmail("a", "b", { paragraphs: ["x"], button: "y", url: 'https://e/"><script>', footer: "" }).html.indexOf("<script>") < 0);
});

test("sign-in only leads back to game pages", () => {
  assert.equal(safeNext("/games/12"), "/games/12");
  for (const bad of ["//evil.example", "/games/1/../../x", "https://evil.example", "/admin", null, "/games/1\n"]) {
    assert.equal(safeNext(bad), null);
  }
});
