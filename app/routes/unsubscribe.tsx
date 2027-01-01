import { env } from "cloudflare:workers";
import { Form, Link } from "react-router";
import { findUnsubscribe, unsubscribe } from "../lib/announcements.server";
import { pageMeta } from "../lib/site";
import type { Route } from "./+types/unsubscribe";

export const meta: Route.MetaFunction = () => pageMeta("Unsubscribe");
export const headers = () => ({ "referrer-policy": "same-origin", "cache-control": "no-store" });

const tokenIn = (request: Request) => new URL(request.url).searchParams.get("token") ?? "";

// Opening the link only asks, because mail scanners open links too.
export async function loader({ request }: Route.LoaderArgs) {
  const link = await findUnsubscribe(env.DB, tokenIn(request));
  return { link: link && { game: link.audience === "interested" ? (link.game_title ?? "this game") : null } };
}

// Works without signing in. Mail apps also post here for their own unsubscribe button.
export async function action({ request }: Route.ActionArgs) {
  return { done: await unsubscribe(env.DB, tokenIn(request)) };
}

export default function Unsubscribe({ loaderData: { link }, actionData }: Route.ComponentProps) {
  if (!link) {
    return (
      <main className="narrow">
        <h1>That link does not work</h1>
        <p>You can turn off emails about new games in your profile.</p>
        <Link to="/profile" className="button">
          Go to your profile
        </Link>
      </main>
    );
  }
  if (actionData?.done) {
    return (
      <main className="narrow">
        <h1>You are unsubscribed</h1>
        <p>
          {link.game
            ? `You will not get more emails about ${link.game}, and you are no longer listed as interested in it.`
            : "You will not get more emails about new games. You can turn them back on in your profile."}
        </p>
        <p>You still get emails about games you sign up for.</p>
      </main>
    );
  }
  return (
    <main className="narrow">
      <h1>{link.game ? `Stop emails about ${link.game}?` : "Stop emails about new games?"}</h1>
      {link.game && <p>This also takes you off the list of interested players.</p>}
      <Form method="post">
        <button className="button">Unsubscribe</button>
      </Form>
    </main>
  );
}
