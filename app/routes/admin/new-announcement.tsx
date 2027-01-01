import { env } from "cloudflare:workers";
import { Link, redirect } from "react-router";
import { AnnouncementForm } from "../../components/announcement-form";
import { Problems } from "../../components/game-form";
import { readAnnouncementForm, type Audience } from "../../lib/announcements";
import { createAnnouncement, listAnnounceableGames } from "../../lib/announcements.server";
import { requireGamemaster } from "../../lib/auth.server";
import { pageMeta } from "../../lib/site";
import type { Route } from "./+types/new-announcement";

export const meta: Route.MetaFunction = () => pageMeta("New announcement");

export async function loader({ request }: Route.LoaderArgs) {
  await requireGamemaster(request);
  const params = new URL(request.url).searchParams;
  return {
    games: await listAnnounceableGames(env.DB),
    draft: { audience: (params.get("to") ?? "news") as Audience, game_id: Number(params.get("game")) || null },
  };
}

export async function action({ request }: Route.ActionArgs) {
  await requireGamemaster(request);
  const games = await listAnnounceableGames(env.DB);
  const { draft, problems } = readAnnouncementForm(
    await request.formData(),
    games.map((game) => game.id),
  );
  if (problems) return { problems };
  return redirect(`/admin/announcements/${await createAnnouncement(env.DB, draft)}`);
}

export default function NewAnnouncement({ loaderData: { games, draft }, actionData }: Route.ComponentProps) {
  return (
    <main className="form-page">
      <Link to="/admin/announcements" className="back">
        Announcements
      </Link>
      <h1>New announcement</h1>
      <Problems list={actionData?.problems} />
      <AnnouncementForm draft={draft} games={games} button="Save and preview" />
      <p className="hint">Nothing is sent yet. The next page shows the email and who gets it.</p>
    </main>
  );
}
