import assert from "node:assert/strict";
import { test } from "node:test";
import { dateLabels, describeLength, readGameForm, type GameDetails, type Status } from "../app/lib/games.ts";
import {
  changeStatus,
  createGame,
  deleteDraft,
  getGame,
  getPublicGame,
  listAllGames,
  listPublicGames,
  updateGame,
} from "../app/lib/games.server.ts";
import { testDatabase } from "./d1.ts";

function form(changes: Record<string, string | string[]> = {}) {
  const fields: Record<string, string | string[]> = {
    title: "The Sunken Keep",
    kind: "one-shot",
    system: "D&D 5e",
    description: "A dungeon crawl.",
    experience: "any",
    content_warnings: "Drowning",
    cover_image_url: "https://example.com/keep.jpg",
    seats: "5",
    location: "Secret address",
    starts_at: "2099-01-15T19:00",
    hours: "4",
    ...changes,
  };
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) for (const item of [value].flat()) data.append(name, item);
  return data;
}

function details(changes?: Record<string, string | string[]>): GameDetails {
  const { game, problems } = readGameForm(form(changes));
  assert.equal(problems, null);
  return game!;
}

async function saved(changes?: Record<string, string | string[]>, ...statuses: Status[]) {
  const db = testDatabase();
  const id = await createGame(db, details(changes));
  for (const status of statuses) assert.deepEqual(await changeStatus(db, (await getGame(db, id))!, status), []);
  return { db, id, game: (await getGame(db, id))! };
}

const NO_DATE = { starts_at: "", hours: "4" };

test("a new game is a draft and keeps every field", async () => {
  const { game, id } = await saved();
  assert.deepEqual(game, { id, status: "draft", ...details() });
});

test("the form refuses bad values", () => {
  const bad: [Record<string, string | string[]>, RegExp][] = [
    [{ title: "  " }, /title/],
    [{ kind: "raid" }, /one-shot or campaign/],
    [{ kind: "toString" }, /one-shot or campaign/],
    [{ experience: "" }, /experience/],
    [{ seats: "0" }, /Seats/],
    [{ seats: "7" }, /Seats/],
    [{ seats: "2.5" }, /Seats/],
    [{ cover_image_url: "http://example.com/a.jpg" }, /https/],
    [{ cover_image_url: "javascript:alert(1)" }, /https/],
    [{ hours: "0" }, /length/],
    [{ hours: "" }, /length/],
    [{ starts_at: "2027-03-14T02:30" }, /not a real date/],
    [{ starts_at: ["2099-01-01T19:00", "2099-01-02T19:00"], hours: ["4", "4"] }, /only one date/],
  ];
  for (const [changes, expected] of bad) {
    const { problems } = readGameForm(form(changes));
    assert.match(problems?.join(" ") ?? "", expected, JSON.stringify(changes));
  }
});

test("campaign dates are sorted and empty rows ignored", () => {
  const game = details({
    kind: "campaign",
    starts_at: ["2099-02-01T19:00", "", "2099-01-01T19:00"],
    hours: ["3", "4", "4.5"],
  });
  assert.deepEqual(game.sessions.map((session) => session.minutes), [270, 180]);
});

test("a game without a date cannot open", async () => {
  const { db, id, game } = await saved(NO_DATE);
  assert.match((await changeStatus(db, game, "open")).join(), /date and time/);
  assert.equal((await getGame(db, id))!.status, "draft");
});

test("the database itself refuses to open a game without a date", async () => {
  const { db, id } = await saved(NO_DATE);
  await assert.rejects(db.prepare("UPDATE games SET status = 'open' WHERE id = ?").bind(id).run(), /needs a date/);
});

test("a game without a date can gauge interest, then open once it has one", async () => {
  const { db, id, game } = await saved(NO_DATE, "gauging");
  assert.deepEqual(await updateGame(db, game, details()), []);
  assert.deepEqual(await changeStatus(db, (await getGame(db, id))!, "open"), []);
});

test("an open game cannot lose its only date", async () => {
  const { db, id, game } = await saved({}, "open");
  assert.match((await updateGame(db, game, details(NO_DATE))).join(" "), /date and time.*Open for sign-up/);
  assert.equal((await getGame(db, id))!.sessions.length, 1);
});

test("a failed save changes nothing", async () => {
  const { db, id, game } = await saved({}, "open");
  // Skips the app's own check, as a bug might, to reach the database's.
  await assert.rejects(updateGame(db, { ...game, status: "draft" }, details({ ...NO_DATE, title: "Changed" })), /needs a date/);
  assert.deepEqual(await getGame(db, id), game);
});

test("status changes that skip steps or use old pages are refused", async () => {
  const { db, id, game } = await saved();
  assert.match((await changeStatus(db, game, "finished")).join(), /not allowed/);
  assert.match((await changeStatus(db, game, "nonsense" as Status)).join(), /not allowed/);
  assert.deepEqual(await changeStatus(db, game, "gauging"), []);
  assert.match((await changeStatus(db, game, "open")).join(), /in the meantime/);
  assert.equal((await getGame(db, id))!.status, "gauging");
});

test("the public never sees drafts or locations", async () => {
  const { db, id, game } = await saved();
  assert.equal(await getPublicGame(db, id), null);
  assert.deepEqual(await listPublicGames(db), []);
  assert.equal((await listAllGames(db)).length, 1);
  await changeStatus(db, game, "gauging");
  const shown = [await getPublicGame(db, id), await listPublicGames(db)];
  assert.match(JSON.stringify(shown), /Sunken Keep/);
  assert.doesNotMatch(JSON.stringify(shown), /Secret address|location/);
});

test("only drafts can be deleted", async () => {
  const draft = await saved();
  assert.equal(await deleteDraft(draft.db, draft.id), true);
  assert.equal(await getGame(draft.db, draft.id), null);
  const open = await saved({}, "open");
  assert.equal(await deleteDraft(open.db, open.id), false);
});

test("length and dates are described from the sessions", () => {
  const campaign = (...starts_at: string[]) =>
    details({ kind: "campaign", starts_at, hours: starts_at.map(() => "3") }).sessions;
  const weekly = campaign("2027-01-28T19:00", "2027-02-04T19:00", "2027-04-01T19:00");
  assert.equal(describeLength("campaign", weekly), "3 Thursdays, to April\u00a01");
  assert.deepEqual(dateLabels(weekly), ["Jan 28", "Feb 4", "Apr 1"]);
  const mixed = campaign("2027-01-28T19:00", "2027-01-30T13:00");
  assert.equal(describeLength("campaign", mixed), "2 sessions, to January\u00a030");
  assert.deepEqual(dateLabels(mixed), ["Thu, Jan 28, 7 to 10 pm ET", "Sat, Jan 30, 1 to 4 pm ET"]);
  assert.equal(describeLength("campaign", []), "Several sessions");
  assert.equal(describeLength("one-shot", weekly.slice(0, 1)), "One session");
});

test("lists carry each game's own sessions and a short description", async () => {
  const db = testDatabase();
  const first = await createGame(db, details({ description: "x".repeat(900) }));
  await createGame(db, details({ title: "No date", starts_at: "" }));
  const games = await listAllGames(db);
  assert.deepEqual(games.map((game) => game.sessions.length), [1, 0]);
  assert.equal(games[0].id, first);
  assert.equal(games[0].description.length, 400);
});
