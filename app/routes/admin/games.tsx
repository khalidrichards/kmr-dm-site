import { env } from "cloudflare:workers";
import { Link } from "react-router";
import { requireGamemaster } from "../../lib/auth.server";
import { KINDS, STATUSES } from "../../lib/games";
import { listAllGames } from "../../lib/games.server";
import { formatTime } from "../../lib/time";
import type { Route } from "./+types/games";

export async function loader({ request }: Route.LoaderArgs) {
  await requireGamemaster(request);
  return { games: await listAllGames(env.DB) };
}

export default function AdminGames({ loaderData: { games } }: Route.ComponentProps) {
  return (
    <main>
      <h1>Manage games</h1>
      <p>
        <Link to="/admin/games/new">New game</Link>
      </p>
      {games.length === 0 ? (
        <p>No games yet.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Title</th>
              <th>Status</th>
              <th>Type</th>
              <th>Next date</th>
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
                <td>{game.next_session ? formatTime(game.next_session) : game.session_count ? "All in the past" : "TBD"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
