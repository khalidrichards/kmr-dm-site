import { env } from "cloudflare:workers";
import { data, Form, Link, redirect } from "react-router";
import { Problems } from "../components/game-form";
import { GameCover, Interested, Seats } from "../components/game-cover";
import { getPlayer, requirePlayer } from "../lib/auth.server";
import { dateLabels, describeLength, EXPERIENCE, MAX_NOTE } from "../lib/games";
import { getGame, getPublicGame } from "../lib/games.server";
import { notify } from "../lib/notify.server";
import { getContacts, dropInterest, getStanding, showInterest, signUp, withdraw } from "../lib/signups.server";
import { pageMeta } from "../lib/site";
import type { Route } from "./+types/game";

export async function loader({ request, params }: Route.LoaderArgs) {
  const id = Number(params.id);
  const [game, player] = await Promise.all([getPublicGame(env.DB, id), getPlayer(request)]);
  if (!game) throw new Response(null, { status: 404 });
  return {
    game,
    now: Math.floor(Date.now() / 1000),
    gamemaster: player?.gamemaster ?? false,
    standing: player && (await getStanding(env.DB, id, player.id)),
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  const player = await requirePlayer(request);
  const game = await getGame(env.DB, Number(params.id));
  if (!game || game.status === "draft") throw new Response(null, { status: 404 });
  const form = await request.formData();
  const note = String(form.get("note") ?? "").trim();
  const refuse = (problem: string) => data({ problems: [problem] }, { status: 400 });

  switch (form.get("action")) {
    case "withdraw": {
      const promoted = await withdraw(env.DB, game.id, player.id);
      notify(request, "promoted", game, await getContacts(env.DB, promoted));
      break;
    }
    case "drop-interest":
      await dropInterest(env.DB, game.id, player.id);
      break;
    case "sign-up":
    case "show-interest": {
      if (player.gamemaster) return refuse("You run this game.");
      if (note.length > MAX_NOTE) return refuse(`Keep the note to ${MAX_NOTE} characters.`);
      const [contact] = await getContacts(env.DB, [player.id]);
      if (!contact?.name) return redirect(`/profile?next=/games/${game.id}`);
      if (form.get("action") === "show-interest") {
        if (!(await showInterest(env.DB, game.id, player.id, note))) return refuse("This game changed. Check the page and try again.");
        break;
      }
      const seat = await signUp(env.DB, game.id, player.id, note);
      if (seat) notify(request, seat, game, [contact]);
      else if (!(await getStanding(env.DB, game.id, player.id))?.seat) return refuse("Sign-up is not open any more.");
      break;
    }
    default:
      throw new Response(null, { status: 400 });
  }
  return { problems: null };
}

export const meta: Route.MetaFunction = ({ loaderData }) => pageMeta(loaderData?.game.title);

export default function GamePage({ loaderData, actionData }: Route.ComponentProps) {
  const { game, now, standing } = loaderData;
  return (
    <main className="game-page">
      <Link to="/" className="back">
        All games
      </Link>
      <GameCover game={game} now={now} />
      <div className="columns">
        <div className="game-details">
          <h1>{game.title}</h1>
          <p className="game-description pre-line">{game.description}</p>
          <dl className="facts">
            <dt>Length</dt>
            <dd>{describeLength(game.kind, game.sessions)}</dd>
            <dt>System</dt>
            <dd>{game.system || "Not decided yet"}</dd>
            <dt>Experience</dt>
            <dd>{EXPERIENCE[game.experience]}</dd>
            <dt>Location</dt>
            <dd className="pre-line">
              {standing?.seat === "confirmed" ? standing.location || "Not set yet" : "Shared with confirmed players"}
            </dd>
          </dl>
          {game.sessions.length > 1 && (
            <ol aria-label="Session dates" className="dates">
              {dateLabels(game.sessions).map((label, index) => (
                <li key={game.sessions[index].starts_at}>{label}</li>
              ))}
            </ol>
          )}
          <div className="box">
            <strong>Content warnings</strong>
            <p className="pre-line">{game.content_warnings || "None listed"}</p>
          </div>
        </div>
        <section className="panel">
          <Problems list={actionData?.problems} />
          <Panel {...loaderData} />
        </section>
      </div>
    </main>
  );
}

function Panel({ game, now, gamemaster, standing }: Route.ComponentProps["loaderData"]) {
  const seats = <Seats count={game.seats} taken={game.taken} />;
  if (game.status === "finished") return <Message title="This game is finished">Thanks to everyone who played.</Message>;
  if (game.status === "cancelled") return <Message title="This game is cancelled">It will not run as planned.</Message>;
  if (gamemaster) {
    return (
      <>
        <h2>You run this game</h2>
        {game.status === "gauging" ? <Interested count={game.interested} /> : seats}
        <Link to={`/admin/games/${game.id}`} className="button">
          Manage game and players
        </Link>
      </>
    );
  }
  if (standing?.seat) {
    const confirmed = standing.seat === "confirmed";
    return (
      <>
        <h2>{confirmed ? "You have a seat" : "You are on the waitlist"}</h2>
        <p>
          {confirmed
            ? "Khalid is expecting you. The location is on this page."
            : "If a seat opens up, it goes to the first person waiting, and you get an email."}
        </p>
        <details>
          <summary>{confirmed ? "I can no longer make it" : "Leave the waitlist"}</summary>
          <Act action="withdraw" label={confirmed ? "Give up my seat" : "Leave the waitlist"} />
        </details>
      </>
    );
  }
  if (game.status === "closed") return <Message title="Sign-up is closed">This game is not taking new players.</Message>;
  if (game.status === "open" && !game.sessions.some((session) => session.starts_at > now)) {
    return <Message title="Sign-up is over">The dates of this game have passed.</Message>;
  }

  const gauging = game.status === "gauging";
  const full = game.taken >= game.seats;
  const interested = standing?.interest !== null && standing?.interest !== undefined;
  const heading = gauging
    ? interested
      ? "Khalid knows you are interested"
      : "Interested in this one?"
    : full
      ? "Join the waitlist"
      : "Sign up for a seat";
  const label = gauging ? "Show interest" : full ? "Join the waitlist" : "Sign up";
  const page = `/games/${game.id}`;
  return (
    <>
      <h2>{heading}</h2>
      {gauging ? (
        <>
          <Interested count={game.interested} you={interested} />
          <p>
            {interested
              ? "You get an email when sign-up opens. This does not hold a seat."
              : "Sign-up is not open yet. Show interest and you get an email when it is. It does not hold a seat."}
          </p>
        </>
      ) : (
        seats
      )}
      {!standing ? (
        <>
          <p>Sign in with your email first. You will come back to this page.</p>
          <Link to={`/sign-in?next=${page}`} className="button">
            Sign in
          </Link>
        </>
      ) : !standing.has_profile ? (
        <>
          <p>Set up your profile first, so Khalid knows who you are.</p>
          <Link to={`/profile?next=${page}`} className="button">
            Set up your profile
          </Link>
        </>
      ) : (
        <>
          <Form method="post">
            <label className="field">
              {gauging ? "Days that usually suit you (optional)" : "Anything Khalid should know? (optional)"}
              <textarea name="note" rows={3} maxLength={MAX_NOTE} defaultValue={gauging ? (standing.interest ?? "") : ""} />
            </label>
            {!gauging && game.kind === "campaign" && (
              <label className="check">
                <input type="checkbox" required />I can make most of the dates
              </label>
            )}
            <button name="action" value={gauging ? "show-interest" : "sign-up"} className="button">
              {interested && gauging ? "Save changes" : label}
            </button>
          </Form>
          {interested && gauging && <Act action="drop-interest" label="I am no longer interested" />}
        </>
      )}
    </>
  );
}

const Message = ({ title, children }: { title: string; children: string }) => (
  <>
    <h2>{title}</h2>
    <p>{children}</p>
  </>
);

const Act = ({ action, label }: { action: string; label: string }) => (
  <Form method="post">
    <button name="action" value={action} className="button outline">
      {label}
    </button>
  </Form>
);
