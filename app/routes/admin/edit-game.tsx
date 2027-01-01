import { env } from "cloudflare:workers";
import { Form, Link, redirect } from "react-router";
import { GameForm, Problems } from "../../components/game-form";
import { requireGamemaster } from "../../lib/auth.server";
import { nextStatuses, problemsWith, readGameForm, STATUSES, type Status } from "../../lib/games";
import { changeStatus, deleteDraft, getGame, updateGame } from "../../lib/games.server";
import { pageMeta } from "../../lib/site";
import type { Route } from "./+types/edit-game";

export const meta: Route.MetaFunction = ({ loaderData }) => pageMeta(`Edit ${loaderData?.game.title ?? "game"}`);

const ACTIONS: Record<Status, string> = {
  draft: "Move back to draft",
  gauging: "Gauge interest",
  open: "Open for sign-up",
  closed: "Close sign-up",
  finished: "Mark as finished",
  cancelled: "Cancel game",
};

async function load(params: { id: string }) {
  const game = await getGame(env.DB, Number(params.id));
  if (!game) throw new Response(null, { status: 404 });
  return game;
}

export async function loader({ request, params }: Route.LoaderArgs) {
  await requireGamemaster(request);
  return { game: await load(params) };
}

export async function action({ request, params }: Route.ActionArgs) {
  await requireGamemaster(request);
  const current = await load(params);
  const form = await request.formData();

  if (form.has("delete")) {
    if (await deleteDraft(env.DB, current.id)) return redirect("/admin");
    return { problems: ["Only drafts can be deleted. Cancel the game instead."], saved: false };
  }
  if (form.has("status")) {
    const problems = await changeStatus(env.DB, current, String(form.get("status")) as Status);
    return { problems, saved: problems.length === 0 };
  }
  const { game, problems } = readGameForm(form);
  if (problems) return { problems, saved: false };
  const rejected = await updateGame(env.DB, current, game);
  return { problems: rejected, saved: rejected.length === 0 };
}

export default function EditGame({ loaderData: { game }, actionData }: Route.ComponentProps) {
  return (
    <main className="form-page game-page">
      <Link to="/admin" className="back">
        Manage games
      </Link>
      <h1>{game.title}</h1>
      <Problems list={actionData?.problems} />
      {actionData?.saved && (
        <p role="status" className="notice">
          Saved.
        </p>
      )}

      <section className="status-box">
        <h2>Status: {STATUSES[game.status]}</h2>
        {game.status !== "draft" && (
          <p>
            <Link to={`/games/${game.id}`}>See the public page</Link>
          </p>
        )}
        <div className="status-actions">
          {nextStatuses(game.status).map((status) => {
            const missing = problemsWith(status, game);
            return (
              <Form method="post" key={status}>
                <button name="status" value={status} disabled={missing.length > 0} className="button outline">
                  {status === "closed" && game.status === "finished" ? "Undo finished" : ACTIONS[status]}
                </button>
                {missing.length > 0 && <span className="hint">First: {missing.join(" ")}</span>}
              </Form>
            );
          })}
        </div>
        {game.status === "draft" && (
          <details>
            <summary>Delete this draft</summary>
            <Form method="post">
              <button name="delete" value="yes" className="button outline">
                Delete for good
              </button>
            </Form>
          </details>
        )}
      </section>

      <h2>Details</h2>
      <GameForm key={game.id} game={game} button="Save changes" />
    </main>
  );
}
