import { env } from "cloudflare:workers";
import { Link } from "react-router";
import { GameCover, Seats } from "../components/game-cover";
import { dateLabels, describeLength, EXPERIENCE, type Status } from "../lib/games";
import { getPublicGame } from "../lib/games.server";
import { pageMeta } from "../lib/site";
import type { Route } from "./+types/game";

// The sign-up and interest forms go in this panel once players can sign in.
const PANELS: Record<Exclude<Status, "draft">, { title: string; text: string }> = {
  open: { title: "Open for sign-up", text: "The sign-up form is not ready yet. It will be here soon." },
  gauging: { title: "Gauging interest", text: "Sign-up is not open yet. Soon you will be able to show interest here." },
  closed: { title: "Sign-up is closed", text: "This game is not taking new players." },
  finished: { title: "This game is finished", text: "Thanks to everyone who played." },
  cancelled: { title: "This game is cancelled", text: "It will not run as planned." },
};

export async function loader({ params }: Route.LoaderArgs) {
  const game = await getPublicGame(env.DB, Number(params.id));
  if (!game) throw new Response(null, { status: 404 });
  return { game, now: Math.floor(Date.now() / 1000) };
}

export const meta: Route.MetaFunction = ({ loaderData }) => pageMeta(loaderData?.game.title);

export default function GamePage({ loaderData: { game, now } }: Route.ComponentProps) {
  const panel = PANELS[game.status as keyof typeof PANELS];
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
            <dd>Shared with confirmed players</dd>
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
          <h2>{panel.title}</h2>
          {(game.status === "open" || game.status === "gauging") && <Seats count={game.seats} />}
          <p>{panel.text}</p>
        </section>
      </div>
    </main>
  );
}
