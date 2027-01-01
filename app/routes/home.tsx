import { env } from "cloudflare:workers";
import { useState } from "react";
import { Link } from "react-router";
import { GameCover, Interested, Seats } from "../components/game-cover";
import { describeLength, EXPERIENCE, type Kind } from "../lib/games";
import { listPublicGames, type GameSummary } from "../lib/games.server";
import type { Route } from "./+types/home";

const FILTERS: { label: string; kind: Kind | null }[] = [
  { label: "All games", kind: null },
  { label: "One-shots", kind: "one-shot" },
  { label: "Campaigns", kind: "campaign" },
];

export async function loader() {
  return { games: await listPublicGames(env.DB), now: Math.floor(Date.now() / 1000) };
}

const isOver = (game: GameSummary) => game.status === "finished" || game.status === "cancelled";

export default function Home({ loaderData: { games, now } }: Route.ComponentProps) {
  const [kind, setKind] = useState<Kind | null>(null);
  const shown = games.filter((game) => !kind || game.kind === kind);
  const upcoming = shown.filter((game) => !isOver(game));
  const past = shown.filter(isOver);
  return (
    <main className="game-list">
      <div className="title-row">
        <div>
          <h1>Upcoming games</h1>
          <p className="hint">Times are Eastern.</p>
        </div>
        <div className="filters" role="group" aria-label="Filter games">
          {FILTERS.map((filter) => (
            <button key={filter.label} type="button" aria-pressed={kind === filter.kind} onClick={() => setKind(filter.kind)}>
              {filter.label}
            </button>
          ))}
        </div>
      </div>
      {upcoming.length > 0 ? <Cards games={upcoming} now={now} /> : <p>Nothing here right now. Check back soon.</p>}
      {past.length > 0 && (
        <>
          <h2>Past and cancelled</h2>
          <Cards games={past} now={now} />
        </>
      )}
    </main>
  );
}

const Cards = ({ games, now }: { games: GameSummary[]; now: number }) => (
  <div className="cards">
    {games.map((game) => (
      <Card key={game.id} game={game} now={now} />
    ))}
  </div>
);

function Card({ game, now }: { game: GameSummary; now: number }) {
  const label = game.status === "open" ? "View and sign up" : game.status === "gauging" ? "Show interest" : "View game";
  return (
    <article className="card">
      <GameCover game={game} now={now} />
      <div className="card-body">
        <h2 className="card-title">{game.title}</h2>
        <p className="card-description">{game.description}</p>
        <dl className="facts">
          <dt>Length</dt>
          <dd>{describeLength(game.kind, game.sessions)}</dd>
          <dt>System</dt>
          <dd>{game.system || "Not decided yet"}</dd>
          <dt>Experience</dt>
          <dd>{EXPERIENCE[game.experience]}</dd>
          <dt>Content warnings</dt>
          <dd>{game.content_warnings || "None listed"}</dd>
        </dl>
        <div className="card-end">
          <Link
            to={`/games/${game.id}`}
            className={game.status === "open" ? "button" : "button outline"}
            aria-label={`${label}: ${game.title}`}
          >
            {label}
          </Link>
          {game.status === "open" && <Seats count={game.seats} taken={game.taken} />}
          {game.status === "gauging" && <Interested count={game.interested} />}
        </div>
      </div>
    </article>
  );
}
