import { env } from "cloudflare:workers";
import { Form, Link, redirect } from "react-router";
import { GameForm, Problems } from "../../components/game-form";
import { requireGamemaster } from "../../lib/auth.server";
import { nextStatuses, problemsWith, readGameForm, STATUSES, type Status } from "../../lib/games";
import { canPost, dateNews, DISCORD_RESULT, gamePost, isNews, postToDiscord } from "../../lib/discord.server";
import { changeStatus, deleteDraft, getGame, getPublicGame, updateGame } from "../../lib/games.server";
import { notify } from "../../lib/notify.server";
import { PLACES, PLAYER_EXPERIENCE } from "../../lib/profiles";
import { fillSeats, getContacts, getRoster, takeInterestedToEmail, withdraw, type Roster } from "../../lib/signups.server";
import { pageMeta } from "../../lib/site";
import type { Route } from "./+types/edit-game";

export const meta: Route.MetaFunction = ({ loaderData }) => pageMeta(`Edit ${loaderData?.game.title ?? "game"}`);

const ACTIONS: Record<Status, string> = {
  draft: "Move back to draft",
  gauging: "Gauge interest",
  open: "Open for sign-up",
  closed: "Close sign-up",
  finished: "Mark as finished",
  cancelled: "Cancel game",
};

async function load(params: { id: string }) {
  const game = await getGame(env.DB, Number(params.id));
  if (!game) throw new Response(null, { status: 404 });
  return game;
}

/** Posts what the public page shows right now. */
async function post(request: Request, id: number, headline?: string) {
  const game = await getPublicGame(env.DB, id);
  if (!game || !canPost(game.status)) return "failed";
  return postToDiscord(env.DISCORD_WEBHOOK_URL, gamePost(game, new URL(request.url).origin, headline));
}

export async function loader({ request, params }: Route.LoaderArgs) {
  await requireGamemaster(request);
  const game = await load(params);
  return {
    game,
    roster: await getRoster(env.DB, game.id),
    canPost: canPost(game.status),
    news: nextStatuses(game.status).filter((status) => isNews(game.status, status)),
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  await requireGamemaster(request);
  const current = await load(params);
  const form = await request.formData();

  if (form.has("delete")) {
    if (await deleteDraft(env.DB, current.id)) return redirect("/admin");
    return { problems: ["Only drafts can be deleted. Cancel the game instead."], saved: false };
  }
  if (form.has("discord")) {
    const result = await post(request, current.id);
    return result === "failed" ? { problems: [DISCORD_RESULT.failed], saved: false } : { problems: [], saved: false, done: DISCORD_RESULT[result] };
  }
  if (form.has("status")) {
    const status = String(form.get("status")) as Status;
    const problems = await changeStatus(env.DB, current, status);
    if (problems.length === 0 && status === "open") {
      notify(request, "opened", current, await takeInterestedToEmail(env.DB, current.id));
      notify(request, "promoted", current, await getContacts(env.DB, await fillSeats(env.DB, current.id)));
    }
    if (problems.length === 0 && status === "cancelled") {
      const { confirmed, waitlisted } = await getRoster(env.DB, current.id);
      notify(request, "cancelled", current, [...confirmed, ...waitlisted]);
    }
    if (problems.length === 0 && isNews(current.status, status) && (await post(request, current.id)) === "failed") {
      return { problems: ["The status is saved, but Discord did not take the post. Try “Post to Discord” in a minute."], saved: true };
    }
    return { problems, saved: problems.length === 0 };
  }
  if (form.has("remove")) {
    const promoted = await withdraw(env.DB, current.id, Number(form.get("remove")));
    notify(request, "promoted", current, await getContacts(env.DB, promoted));
    return { problems: [], saved: true };
  }
  const { game, problems } = readGameForm(form);
  if (problems) return { problems, saved: false };
  const rejected = await updateGame(env.DB, current, game);
  if (rejected.length === 0) {
    const updated = { ...current, ...game };
    const isLive = canPost(current.status) && current.status !== "cancelled";
    const headline = isLive && dateNews(current.sessions, game.sessions);
    // Before the waitlist moves up, because those players get the new dates with their seat.
    if (headline) notify(request, "rescheduled", updated, (await getRoster(env.DB, current.id)).confirmed);
    // More seats may let in the waitlist.
    notify(request, "promoted", updated, await getContacts(env.DB, await fillSeats(env.DB, current.id)));
    if (headline && (await post(request, current.id, headline)) === "failed") {
      return { problems: ["The changes are saved, but Discord did not take the post. Try “Post to Discord” in a minute."], saved: true };
    }
  }
  return { problems: rejected, saved: rejected.length === 0 };
}

export default function EditGame({ loaderData: { game, roster, canPost, news }, actionData }: Route.ComponentProps) {
  const playing = roster.confirmed.length + roster.waitlisted.length;
  const unemailed = game.status === "gauging" || game.status === "draft" ? roster.interested.length : 0;
  return (
    <main className="form-page game-page">
      <Link to="/admin" className="back">
        Manage games
      </Link>
      <h1>{game.title}</h1>
      <Problems list={actionData?.problems} />
      {actionData?.saved && (
        <p role="status" className="notice">
          Saved.
        </p>
      )}
      {actionData && "done" in actionData && (
        <p role="status" className="notice">
          {actionData.done}
        </p>
      )}

      <section className="status-box">
        <h2>Status: {STATUSES[game.status]}</h2>
        {game.status !== "draft" && (
          <p>
            <Link to={`/games/${game.id}`}>See the public page</Link>
          </p>
        )}
        <div className="status-actions">
          {nextStatuses(game.status).map((status) => {
            const missing = problemsWith(status, game);
            return (
              <Form method="post" key={status}>
                <button name="status" value={status} disabled={missing.length > 0} className="button outline">
                  {status === "closed" && game.status === "finished" ? "Undo finished" : ACTIONS[status]}
                </button>
                {status === "open" && missing.length === 0 && unemailed > 0 && (
                  <span className="hint">Emails interested players who have not heard yet.</span>
                )}
                {status === "cancelled" && playing > 0 && <span className="hint">Emails everyone who signed up.</span>}
                {news.includes(status) && missing.length === 0 && <span className="hint">Posts to Discord.</span>}
                {missing.length > 0 && <span className="hint">First: {missing.join(" ")}</span>}
              </Form>
            );
          })}
        </div>
        {canPost && (
          <Form method="post">
            <button name="discord" value="post" className="button outline">
              Post to Discord
            </button>
            <p className="hint">Posts the game as it is now.</p>
          </Form>
        )}
        {game.status === "draft" && (
          <details>
            <summary>Delete this draft</summary>
            <Form method="post">
              <button name="delete" value="yes" className="button outline">
                Delete for good
              </button>
            </Form>
          </details>
        )}
      </section>

      <RosterList game={game} roster={roster} />

      <h2>Details</h2>
      {canPost && game.status !== "cancelled" && (
        <p className="hint">When you save new dates, they are posted to Discord and emailed to everyone with a seat.</p>
      )}
      <GameForm key={game.id} game={game} button="Save changes" />
    </main>
  );
}

function RosterList({ game, roster }: { game: { id: number; seats: number; status: Status }; roster: Roster }) {
  const groups = [
    { title: `Seats (${roster.confirmed.length} of ${game.seats})`, people: roster.confirmed, removable: true },
    { title: "Waitlist", people: roster.waitlisted, removable: true },
    { title: "Interested", people: roster.interested, removable: false },
    { title: "Withdrew or removed", people: roster.withdrawn, removable: false },
  ].filter((group) => group.people.length > 0);
  const canRemove = game.status === "open" || game.status === "closed";
  const signedUp = roster.confirmed.length + roster.waitlisted.length > 0;
  return (
    <section className="roster">
      <h2>Players</h2>
      {groups.length === 0 && <p>Nobody yet.</p>}
      {game.status !== "draft" && (signedUp || roster.interested.length > 0) && (
        <p>
          <Link to={`/admin/announcements/new?game=${game.id}&to=${signedUp ? "players" : "interested"}`}>Write to these players</Link>
        </p>
      )}
      {groups.map(({ title, people, removable }) => (
        <div key={title} className="roster">
          <h3>{title}</h3>
          {people.map((person) => (
            <div key={person.id} className="person">
              <div>
                <strong>{person.name}</strong> {person.pronouns && `(${person.pronouns})`}{" "}
                <a href={`mailto:${person.email}`}>{person.email}</a>
                <p className="hint">
                  {person.experience && PLAYER_EXPERIENCE[person.experience]}
                  {person.place && ` · ${PLACES[person.place]}`}
                </p>
                {person.note && <p className="pre-line">{person.note}</p>}
              </div>
              {removable && canRemove && (
                <details>
                  <summary>Remove</summary>
                  <Form method="post">
                    <button name="remove" value={person.id} className="button outline">
                      Remove {person.name}
                    </button>
                  </Form>
                </details>
              )}
            </div>
          ))}
        </div>
      ))}
      {canRemove && roster.confirmed.length > 0 && (
        <p className="hint">Removing someone does not email them. A freed seat goes to the first person on the waitlist, who gets an email.</p>
      )}
    </section>
  );
}
