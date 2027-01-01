import { env } from "cloudflare:workers";
import { Form, Link, redirect } from "react-router";
import { AnnouncementForm } from "../../components/announcement-form";
import { Problems } from "../../components/game-form";
import { AUDIENCES, readAnnouncementForm } from "../../lib/announcements";
import {
  announcementEmail,
  deleteAnnouncementDraft,
  deliver,
  getAnnouncement,
  listAnnounceableGames,
  listDeliveries,
  listRecipients,
  startSending,
  updateAnnouncement,
} from "../../lib/announcements.server";
import { requireGamemaster } from "../../lib/auth.server";
import { announcementPost, DISCORD_RESULT, postToDiscord } from "../../lib/discord.server";
import { sendEmails } from "../../lib/email.server";
import { pageMeta } from "../../lib/site";
import { formatTime } from "../../lib/time";
import type { Route } from "./+types/announcement";

export const meta: Route.MetaFunction = ({ loaderData }) => pageMeta(loaderData?.announcement.subject);

async function load(params: { id: string }) {
  const announcement = await getAnnouncement(env.DB, Number(params.id));
  if (!announcement) throw new Response(null, { status: 404 });
  return announcement;
}

const count = (players: unknown[]) => `${players.length} ${players.length === 1 ? "player" : "players"}`;
const idsOf = (players: { id: number }[]) => players.map((player) => player.id).join(",");

export async function loader({ request, params }: Route.LoaderArgs) {
  const gamemaster = await requireGamemaster(request);
  const announcement = await load(params);
  const [games, recipients, deliveries] = await Promise.all([
    listAnnounceableGames(env.DB),
    listRecipients(env.DB, announcement),
    listDeliveries(env.DB, announcement),
  ]);
  return {
    announcement,
    games,
    recipients,
    // The unsubscribe tokens stay on the server.
    deliveries: deliveries.map(({ token, ...delivery }) => delivery),
    html: announcementEmail(announcement, gamemaster.email, new URL(request.url).origin).html,
    testAddress: gamemaster.email,
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  const gamemaster = await requireGamemaster(request);
  const announcement = await load(params);
  const { origin } = new URL(request.url);
  const form = await request.formData();
  const refuse = (...problems: string[]) => ({ problems, done: null });
  const refused = "Resend did not accept the email. Wait a minute and try again. The reason is in the site's logs.";

  switch (form.get("action")) {
    case "test": {
      const email = announcementEmail(announcement, gamemaster.email, origin);
      email.subject = `[Test] ${email.subject}`;
      if (!env.RESEND_API_KEY) console.log(`Email to ${email.to}: ${email.subject}\n${email.text}`);
      else if (!(await sendEmails(env.RESEND_API_KEY, [email]))) return refuse(refused);
      return { problems: null, done: `Test sent to ${gamemaster.email}.` };
    }
    case "send": {
      if (announcement.game_status === "draft") return refuse("This game is a draft again, so players cannot open its page.");
      const recipients = await listRecipients(env.DB, announcement);
      if (recipients.length === 0) return refuse("Nobody would get this right now.");
      if (idsOf(recipients) !== form.get("players")) return refuse("The list of players just changed. Check it and send again.");
      if (!(await startSending(env.DB, announcement))) return refuse("This was already sent.");
      return (await deliver(env.DB, env.RESEND_API_KEY, announcement, origin)) ? { problems: null, done: "Sent." } : refuse(refused);
    }
    case "retry":
      if (!announcement.sent_at) return refuse("This was not sent yet.");
      return (await deliver(env.DB, env.RESEND_API_KEY, announcement, origin)) ? { problems: null, done: "Sent." } : refuse(refused);
    case "discord": {
      // Messages to the players of one game stay between them.
      if (announcement.audience !== "news") return refuse("Only news for everyone can go to Discord.");
      if (announcement.game_status === "draft") return refuse("This game is a draft again, so players cannot open its page.");
      const result = await postToDiscord(env.DISCORD_WEBHOOK_URL, announcementPost(announcement, origin));
      return result === "failed" ? refuse(DISCORD_RESULT.failed) : { problems: null, done: DISCORD_RESULT[result] };
    }
    case "delete":
      await deleteAnnouncementDraft(env.DB, announcement.id);
      return redirect("/admin/announcements");
  }
  const games = await listAnnounceableGames(env.DB);
  const { draft, problems } = readAnnouncementForm(
    form,
    games.map((game) => game.id),
  );
  if (problems) return refuse(...problems);
  if (!(await updateAnnouncement(env.DB, announcement.id, draft))) return refuse("This was already sent, so it cannot change.");
  return { problems: null, done: "Saved." };
}

export default function AnnouncementPage({ loaderData, actionData }: Route.ComponentProps) {
  const { announcement, games, recipients, deliveries, html, testAddress } = loaderData;
  const unsent = deliveries.filter((delivery) => !delivery.sent_at && delivery.reachable);
  return (
    <main className="form-page">
      <Link to="/admin/announcements" className="back">
        Announcements
      </Link>
      <h1>{announcement.subject}</h1>
      <Problems list={actionData?.problems} />
      {actionData?.done && (
        <p role="status" className="notice">
          {actionData.done}
        </p>
      )}

      <section className="roster">
        <h2>{announcement.sent_at ? "The email" : "Preview"}</h2>
        {/* Our own layout. writeEmail escapes everything that was typed in. */}
        <div className="email" dangerouslySetInnerHTML={{ __html: html }} />
        {!announcement.sent_at && (
          <Form method="post">
            <button name="action" value="test" className="button outline">
              Send me a test
            </button>
            <p className="hint">Goes only to {testAddress}.</p>
          </Form>
        )}
      </section>

      <section className="roster">
        <h2>{announcement.sent_at ? `Sent ${formatTime(announcement.sent_at)}` : "Who gets it"}</h2>
        <p>
          {AUDIENCES[announcement.audience]}
          {announcement.game_title && ` · ${announcement.game_title}`}
        </p>
        {announcement.sent_at ? (
          <>
            <ul className="plain">
              {deliveries.map((player) => (
                <li key={player.id}>
                  {player.name} ({player.email}): {player.sent_at ? "sent" : player.reachable ? "not sent" : "not sent, and no longer on the list"}
                </li>
              ))}
            </ul>
            <p className="hint">“Sent” means that Resend accepted the email. Bounces show up in your Resend account.</p>
            {unsent.length > 0 && (
              <Form method="post">
                <button name="action" value="retry" className="button">
                  Try again for {count(unsent)}
                </button>
              </Form>
            )}
          </>
        ) : recipients.length === 0 ? (
          <p>Nobody right now.</p>
        ) : (
          <>
            <ul className="plain">
              {recipients.map((player) => (
                <li key={player.id}>
                  {player.name} ({player.email})
                </li>
              ))}
            </ul>
            <Form method="post">
              <input type="hidden" name="players" value={idsOf(recipients)} />
              <button name="action" value="send" className="button">
                Send to {count(recipients)}
              </button>
            </Form>
          </>
        )}
      </section>

      {announcement.audience === "news" && (
        <Form method="post">
          <button name="action" value="discord" className="button outline">
            Post to Discord
          </button>
          <p className="hint">Posts the same text to your channel, once for each click. It does not send any email.</p>
        </Form>
      )}

      {!announcement.sent_at && (
        <>
          <h2>Change it</h2>
          <AnnouncementForm key={announcement.id} draft={announcement} games={games} button="Save changes" />
          <details>
            <summary>Delete this draft</summary>
            <Form method="post">
              <button name="action" value="delete" className="button outline">
                Delete for good
              </button>
            </Form>
          </details>
        </>
      )}
    </main>
  );
}
