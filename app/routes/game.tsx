import { env } from "cloudflare:workers";
import { EXPERIENCE, KINDS, STATUSES } from "../lib/games";
import { getPublicGame } from "../lib/games.server";
import { formatLength, formatTime } from "../lib/time";
import type { Route } from "./+types/game";

export async function loader({ params }: Route.LoaderArgs) {
  const game = await getPublicGame(env.DB, Number(params.id));
  if (!game) throw new Response(null, { status: 404 });
  return { game };
}

export const meta: Route.MetaFunction = ({ loaderData }) => [
  { title: loaderData ? `${loaderData.game.title} | KMR games` : "KMR games" },
  { name: "robots", content: "noindex" },
];

export default function GamePage({ loaderData: { game } }: Route.ComponentProps) {
  return (
    <main>
      <h1>{game.title}</h1>
      <p>
        <strong>{STATUSES[game.status]}</strong>
      </p>
      {game.cover_image_url && <img src={game.cover_image_url} alt="" referrerPolicy="no-referrer" width="480" />}
      <p style={{ whiteSpace: "pre-line" }}>{game.description}</p>
      <dl>
        <dt>Type</dt>
        <dd>{KINDS[game.kind]}</dd>
        {game.system && (
          <>
            <dt>Game system</dt>
            <dd>{game.system}</dd>
          </>
        )}
        <dt>Seats</dt>
        <dd>{game.seats}</dd>
        <dt>Experience</dt>
        <dd>{EXPERIENCE[game.experience]}</dd>
        {game.content_warnings && (
          <>
            <dt>Content warnings</dt>
            <dd style={{ whiteSpace: "pre-line" }}>{game.content_warnings}</dd>
          </>
        )}
        <dt>{game.sessions.length > 1 ? "Dates" : "Date"}</dt>
        {game.sessions.length === 0 && <dd>TBD</dd>}
        {game.sessions.map((session) => (
          <dd key={session.starts_at}>
            {formatTime(session.starts_at)}, {formatLength(session.minutes)}
          </dd>
        ))}
        <dt>Location</dt>
        <dd>Shared with confirmed players</dd>
      </dl>
    </main>
  );
}
