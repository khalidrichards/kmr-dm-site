import { Form, Link, redirect } from "react-router";
import { getPlayer, signOut } from "../lib/auth.server";
import { pageMeta } from "../lib/site";
import type { Route } from "./+types/account";

export const meta: Route.MetaFunction = () => pageMeta("Account");

export async function loader({ request }: Route.LoaderArgs) {
  const player = await getPlayer(request);
  if (!player) throw redirect("/sign-in");
  return { email: player.email, gamemaster: player.gamemaster };
}

export async function action({ request }: Route.ActionArgs) {
  return redirect("/", { headers: { "set-cookie": await signOut(request) } });
}

export default function Account({ loaderData }: Route.ComponentProps) {
  return (
    <main className="narrow">
      <h1>You are signed in</h1>
      <p>
        {loaderData.email}
        {loaderData.gamemaster && " (gamemaster)"}
      </p>
      {loaderData.gamemaster && (
        <p>
          <Link to="/admin" className="button">Manage games</Link>
        </p>
      )}
      <Form method="post">
        <button className="button outline">Sign out</button>
      </Form>
    </main>
  );
}
