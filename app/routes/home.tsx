import { env } from "cloudflare:workers";
import { Link } from "react-router";
import { KINDS, STATUSES, type Status } from "../lib/games";
import { listPublicGames, type GameSummary } from "../lib/games.server";
import { formatTime } from "../lib/time";
import type { Route } from "./+types/home";

const SECTIONS: { title: string; statuses: Status[] }[] = [
  { title: "Open for sign-up", statuses: ["open"] },
  { title: "Gauging interest", statuses: ["gauging"] },
  { title: "Closed for sign-up", statuses: ["closed"] },
  { title: "Past and cancelled", statuses: ["finished", "cancelled"] },
];

export async function loader() {
  return { games: await listPublicGames(env.DB) };
}

export default function Home({ loaderData: { games } }: Route.ComponentProps) {
  return (
    <main>
      <h1>KMR games</h1>
      {games.length === 0 && <p>No games yet. Check back soon.</p>}
      {SECTIONS.map(({ title, statuses }) => {
        const shown = games.filter((game) => statuses.includes(game.status));
        if (shown.length === 0) return null;
        return (
          <section key={title}>
            <h2>{title}</h2>
            <ul>
              {shown.map((game) => (
                <li key={game.id}>
                  <Link to={`/games/${game.id}`}>{game.title}</Link> <Summary game={game} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </main>
  );
}

function Summary({ game }: { game: GameSummary }) {
  const facts = [KINDS[game.kind], game.system, `${game.seats} seats`];
  if (game.status === "finished" || game.status === "cancelled") facts.push(STATUSES[game.status]);
  else facts.push(game.next_session ? formatTime(game.next_session) : "Date TBD");
  return <span>{facts.filter(Boolean).join(" · ")}</span>;
}
