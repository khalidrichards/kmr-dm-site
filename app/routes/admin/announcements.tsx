import { env } from "cloudflare:workers";
import { Link } from "react-router";
import { AUDIENCES } from "../../lib/announcements";
import { listAnnouncements } from "../../lib/announcements.server";
import { requireGamemaster } from "../../lib/auth.server";
import { pageMeta } from "../../lib/site";
import { formatTime } from "../../lib/time";
import type { Route } from "./+types/announcements";

export const meta: Route.MetaFunction = () => pageMeta("Announcements");

export async function loader({ request }: Route.LoaderArgs) {
  await requireGamemaster(request);
  return { announcements: await listAnnouncements(env.DB) };
}

export default function Announcements({ loaderData: { announcements } }: Route.ComponentProps) {
  return (
    <main className="form-page">
      <Link to="/admin" className="back">
        Manage games
      </Link>
      <div className="title-row">
        <h1>Announcements</h1>
        <Link to="/admin/announcements/new" className="button">
          New announcement
        </Link>
      </div>
      {announcements.length === 0 && <p>Nothing written yet.</p>}
      {announcements.map((item) => (
        <section key={item.id} className="box">
          <Link to={`/admin/announcements/${item.id}`}>
            <strong>{item.subject}</strong>
          </Link>
          <p>{item.sent_at ? `Sent ${formatTime(item.sent_at)}` : "Draft"}</p>
          <p className="hint">
            {AUDIENCES[item.audience]}
            {item.game_title && ` · ${item.game_title}`}
          </p>
        </section>
      ))}
    </main>
  );
}
