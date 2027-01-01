import { env } from "cloudflare:workers";
import { redirect } from "react-router";
import { GameForm, Problems } from "../../components/game-form";
import { requireGamemaster } from "../../lib/auth.server";
import { readGameForm } from "../../lib/games";
import { createGame } from "../../lib/games.server";
import { pageMeta } from "../../lib/site";
import type { Route } from "./+types/new-game";

export const meta: Route.MetaFunction = () => pageMeta("New game");

export async function loader({ request }: Route.LoaderArgs) {
  await requireGamemaster(request);
  return null;
}

export async function action({ request }: Route.ActionArgs) {
  await requireGamemaster(request);
  const { game, problems } = readGameForm(await request.formData());
  if (problems) return { problems };
  return redirect(`/admin/games/${await createGame(env.DB, game)}`);
}

export default function NewGame({ actionData }: Route.ComponentProps) {
  return (
    <main className="form-page">
      <h1>New game</h1>
      <p>It starts as a draft that only you can see.</p>
      <Problems list={actionData?.problems} />
      <GameForm button="Save draft" />
    </main>
  );
}
