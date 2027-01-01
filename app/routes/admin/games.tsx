import { env } from "cloudflare:workers";
import { Link } from "react-router";
import { requireGamemaster } from "../../lib/auth.server";
import { KINDS, STATUSES } from "../../lib/games";
import { listAllGames } from "../../lib/games.server";
import { pageMeta } from "../../lib/site";
import { formatTime } from "../../lib/time";
import type { Route } from "./+types/games";

export const meta: Route.MetaFunction = () => pageMeta("Manage games");

export async function loader({ request }: Route.LoaderArgs) {
  await requireGamemaster(request);
  return { games: await listAllGames(env.DB) };
}

export default function AdminGames({ loaderData: { games } }: Route.ComponentProps) {
  return (
    <main>
      <div className="title-row">
        <h1>Manage games</h1>
        <div className="actions">
          <Link to="/admin/announcements" className="button outline">
            Announcements
          </Link>
          <Link to="/admin/players" className="button outline">
            Players
          </Link>
          <Link to="/admin/games/new" className="button">
            New game
          </Link>
        </div>
      </div>
      {games.length === 0 ? (
        <p>No games yet.</p>
      ) : (
        <table className="admin-games">
          <thead>
            <tr>
              <th>Title</th>
              <th>Status</th>
              <th>Type</th>
              <th>Next date</th>
              <th>Seats taken</th>
            </tr>
          </thead>
          <tbody>
            {games.map((game) => (
              <tr key={game.id}>
                <td>
                  <Link to={`/admin/games/${game.id}`}>{game.title}</Link>
                </td>
                <td>{STATUSES[game.status]}</td>
                <td>{KINDS[game.kind]}</td>
                <td>{game.next_session ? formatTime(game.next_session) : game.sessions.length ? "All in the past" : "TBD"}</td>
                <td>
                  {game.taken} of {game.seats} seats
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
