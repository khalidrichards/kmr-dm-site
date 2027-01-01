// Posts to the Discord channel behind DISCORD_WEBHOOK_URL. Everything here is public:
// it never mentions a player or a game's location.
import type { GamePageData } from "./games.server.ts";
import { describeLength, EXPERIENCE, type Session, type Status } from "./games.ts";
import { HOST } from "./site.ts";

type Post = {
  content: string;
  embeds: {
    title: string;
    url: string;
    description: string;
    color: number;
    fields?: { name: string; value: string; inline: boolean }[];
    image?: { url: string };
  }[];
};

const PINK = 0xb8124f;
const shorten = (text: string, length: number) => (text.length > length ? `${text.slice(0, length - 1)}…` : text);

/** What to say about a game in each status. Drafts and finished games are not posted. */
const NEWS: Partial<Record<Status, string>> = {
  gauging: "**New game idea.** Show interest if you would like to play.",
  open: "**Sign-up is open.** Seats go to whoever signs up first.",
  closed: "**Sign-up is closed.**",
  cancelled: "**This game is cancelled.**",
};
export const canPost = (status: Status) => status in NEWS;

/** A change of status is posted only when it is news. Reopening a closed game, for example, is not. */
export const isNews = (from: Status, to: Status) =>
  to === "cancelled" || (to === "gauging" && from === "draft") || (to === "open" && from !== "closed");

/** What to say when a visible game gets other dates, or null if they stayed the same. */
export function dateNews(before: Session[], after: Session[]) {
  const key = (sessions: Session[]) => sessions.map(({ starts_at, minutes }) => `${starts_at}/${minutes}`).join();
  if (key(before) === key(after)) return null;
  if (before.length === 0) return "**This game now has a date.**";
  if (after.length === 0) return "**The date of this game is open again.**";
  return after.length > 1 ? "**The dates of this game have changed.**" : "**The date of this game has changed.**";
}

export function gamePost(game: GamePageData, origin: string, headline = NEWS[game.status] ?? ""): Post {
  const [first] = game.sessions;
  const left = Math.max(0, game.seats - game.taken);
  const fields = [
    // Discord shows this time in each reader's own time zone.
    { name: game.sessions.length > 1 ? "Starts" : "When", value: first ? `<t:${first.starts_at}:F>` : "Date not set yet" },
    { name: "Length", value: describeLength(game.kind, game.sessions) },
    { name: "System", value: game.system || "Not decided yet" },
    { name: "Experience", value: EXPERIENCE[game.experience] },
    { name: "Content warnings", value: game.content_warnings || "None listed" },
    ...(game.status === "open" ? [{ name: "Seats", value: left === 0 ? "Full, with a waitlist" : `${left} of ${game.seats} left` }] : []),
  ];
  return {
    content: headline,
    embeds: [
      {
        title: shorten(game.title, 256),
        url: `${origin}/games/${game.id}`,
        description: shorten(game.description, 1000),
        color: PINK,
        fields: game.status === "cancelled" ? [] : fields.map((field) => ({ ...field, value: shorten(field.value, 1000), inline: true })),
        ...(game.cover_image_url && { image: { url: game.cover_image_url } }),
      },
    ],
  };
}

export const announcementPost = (item: { subject: string; message: string; game_id: number | null }, origin: string): Post => ({
  content: "",
  embeds: [
    {
      title: shorten(item.subject, 256),
      url: item.game_id ? `${origin}/games/${item.game_id}` : `${origin}/`,
      description: shorten(item.message, 4000),
      color: PINK,
    },
  ],
});

/** "off" means that no webhook is set, as on your own computer. The post then only goes to the log. */
export async function postToDiscord(webhook: string, post: Post): Promise<"posted" | "failed" | "off"> {
  if (!webhook) {
    console.log(`Discord post: ${JSON.stringify(post)}`);
    return "off";
  }
  if (!/^https:\/\/(\w+\.)?discord(app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(webhook)) {
    console.error("DISCORD_WEBHOOK_URL is not a Discord webhook address.");
    return "failed";
  }
  try {
    const response = await fetch(webhook, {
      method: "POST",
      // Discord asks automated senders to name themselves like this.
      headers: { "content-type": "application/json", "user-agent": `DiscordBot (https://${HOST}, 1.0)` },
      // No allowed mentions, so "@everyone" in a text never pings anyone.
      body: JSON.stringify({ ...post, allowed_mentions: { parse: [] } }),
      signal: AbortSignal.timeout(8_000),
    });
    if (response.ok) return "posted";
    console.error(`Discord refused a post: ${response.status} ${(await response.text()).slice(0, 500)}`);
  } catch (error) {
    // Only the kind of error, because its text could hold the secret address.
    console.error(`Discord could not be reached: ${error instanceof Error ? error.name : "unknown error"}`);
  }
  return "failed";
}

export const DISCORD_RESULT = {
  posted: "Posted to Discord.",
  failed: "Discord did not take the post. Wait a minute and try again.",
  off: "Discord is not set up here, so the post is only in the log.",
};
