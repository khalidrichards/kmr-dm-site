import { Form, Link, redirect } from "react-router";
import { confirmLink } from "../lib/auth.server";
import { pageMeta, safeNext } from "../lib/site";
import type { Route } from "./+types/confirm";

export const meta: Route.MetaFunction = () => pageMeta("Finish signing in");

// Opening the link only shows a button. Mail scanners that open links
// automatically therefore cannot use it up.
export function loader({ request }: Route.LoaderArgs) {
  const params = new URL(request.url).searchParams;
  return { token: params.get("token") ?? "", next: safeNext(params.get("next")) };
}

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const cookie = await confirmLink(request, String(form.get("token") ?? ""));
  if (!cookie) return { failed: true };
  // The game page asks for a profile first if it still needs one.
  return redirect(safeNext(form.get("next")) ?? "/profile", { headers: { "set-cookie": cookie } });
}

// Keeps the token out of the Referer header sent to other sites, and out of caches.
export const headers = () => ({ "referrer-policy": "same-origin", "cache-control": "no-store" });

export default function Confirm({ loaderData, actionData }: Route.ComponentProps) {
  if (actionData?.failed) {
    return (
      <main className="narrow">
        <h1>That link no longer works</h1>
        <p>It has expired or was already used.</p>
        <Link to="/sign-in" className="button">Get a new link</Link>
      </main>
    );
  }
  return (
    <main className="narrow">
      <h1>Finish signing in</h1>
      <Form method="post" className="stack">
        <input type="hidden" name="token" value={loaderData.token} />
        {loaderData.next && <input type="hidden" name="next" value={loaderData.next} />}
        <button className="button">Sign in</button>
      </Form>
    </main>
  );
}
