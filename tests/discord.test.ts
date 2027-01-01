import assert from "node:assert/strict";
import { test } from "node:test";
import { announcementPost, dateNews, gamePost, isNews, postToDiscord } from "../app/lib/discord.server.ts";
import type { GamePageData } from "../app/lib/games.server.ts";

const game: GamePageData = {
  id: 7,
  title: "Salt Crown",
  kind: "campaign",
  status: "open",
  system: "5e",
  description: "x".repeat(3000),
  experience: "any",
  content_warnings: "y".repeat(3000),
  cover_image_url: "https://img.example/a.png",
  seats: 4,
  taken: 1,
  interested: 2,
  sessions: [
    { starts_at: 4_000_000_000, minutes: 180 },
    { starts_at: 4_000_604_800, minutes: 180 },
  ],
};
const HOOK = "https://discord.com/api/webhooks/123/abc-DEF_1";

test("a game post links to the page and keeps within Discord's limits", () => {
  const { content, embeds } = gamePost(game, "https://site.example");
  const [embed] = embeds;
  assert.match(content, /Sign-up is open/);
  assert.equal(embed.url, "https://site.example/games/7");
  assert.ok(embed.description.length <= 4096 && embed.fields!.every((field) => field.value.length <= 1024));
  const value = (name: string) => embed.fields!.find((field) => field.name === name)?.value;
  assert.equal(value("Starts"), "<t:4000000000:F>");
  assert.equal(value("Seats"), "3 of 4 left");
  const [tbd] = gamePost({ ...game, status: "gauging", sessions: [], cover_image_url: "" }, "https://site.example").embeds;
  assert.equal(tbd.fields![0].value, "Date not set yet");
  assert.equal(tbd.image, undefined);
});

test("only real news is posted by itself", () => {
  assert.ok(isNews("draft", "gauging") && isNews("gauging", "open") && isNews("draft", "open") && isNews("closed", "cancelled"));
  assert.ok(!isNews("closed", "open") && !isNews("open", "gauging") && !isNews("open", "closed") && !isNews("gauging", "draft"));
});

test("other dates are news, and anything else about a game is not", () => {
  const [first, second] = game.sessions;
  assert.equal(dateNews(game.sessions, [{ ...first }, { ...second }]), null);
  assert.match(dateNews([], [first])!, /now has a date/);
  assert.match(dateNews([first], [second])!, /date of this game has changed/);
  assert.match(dateNews([first], [{ ...first, minutes: 60 }])!, /changed/);
  assert.match(dateNews([first], [])!, /open again/);
  const headline = dateNews([first], game.sessions)!;
  assert.equal(gamePost(game, "https://site.example", headline).content, headline);
});

test("posts never ping anyone, and failures do not reveal the webhook", async (t) => {
  const errors = t.mock.method(console, "error", () => {});
  const post = announcementPost({ subject: "@everyone", message: "Hi", game_id: null }, "https://site.example");
  const mock = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 204 }));
  assert.equal(await postToDiscord(HOOK, post), "posted");
  const [url, options] = mock.mock.calls[0].arguments as [string, RequestInit];
  assert.equal(url, HOOK);
  assert.deepEqual(JSON.parse(String(options.body)).allowed_mentions, { parse: [] });
  mock.mock.mockImplementation(async () => new Response("slow down", { status: 429 }));
  assert.equal(await postToDiscord(HOOK, post), "failed");
  mock.mock.mockImplementation(async () => Promise.reject(new Error(`cannot reach ${HOOK}`)));
  assert.equal(await postToDiscord(HOOK, post), "failed");
  assert.equal(await postToDiscord("https://evil.example/api/webhooks/1/a", post), "failed");
  assert.equal(mock.mock.callCount(), 3);
  assert.ok(!JSON.stringify(errors.mock.calls.map((call) => call.arguments)).includes("abc-DEF_1"));
});
