import { env } from "cloudflare:workers";
import { Link } from "react-router";
import { requireGamemaster } from "../../lib/auth.server";
import { PLACES, PLAYER_EXPERIENCE } from "../../lib/profiles";
import { listPlayers } from "../../lib/profiles.server";
import { pageMeta } from "../../lib/site";
import type { Route } from "./+types/players";

export const meta: Route.MetaFunction = () => pageMeta("Players");

export async function loader({ request }: Route.LoaderArgs) {
  await requireGamemaster(request);
  return { players: await listPlayers(env.DB) };
}

export default function Players({ loaderData: { players } }: Route.ComponentProps) {
  return (
    <main className="form-page">
      <Link to="/admin" className="back">
        Manage games
      </Link>
      <h1>Players</h1>
      <p className="hint">Everyone who has signed in, including you.</p>
      {players.map((player) => (
        <section key={player.id} className="box player">
          <h2>{player.name || "No profile yet"}</h2>
          <dl className="facts">
            {player.pronouns && (
              <>
                <dt>Pronouns</dt>
                <dd>{player.pronouns}</dd>
              </>
            )}
            <dt>Email</dt>
            <dd>
              <a href={`mailto:${player.email}`}>{player.email}</a>
            </dd>
            {player.experience && (
              <>
                <dt>Experience</dt>
                <dd>{PLAYER_EXPERIENCE[player.experience]}</dd>
              </>
            )}
            {player.place && (
              <>
                <dt>Likes to play</dt>
                <dd>{PLACES[player.place]}</dd>
              </>
            )}
            <dt>New game emails</dt>
            <dd>{player.wants_game_emails ? "Yes" : "No"}</dd>
          </dl>
          {player.bio && <p className="pre-line">{player.bio}</p>}
        </section>
      ))}
    </main>
  );
}
