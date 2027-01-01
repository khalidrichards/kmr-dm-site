import { Form, Link } from "react-router";
import { requestLink } from "../lib/auth.server";
import { pageMeta, safeNext } from "../lib/site";
import type { Route } from "./+types/sign-in";

export const meta: Route.MetaFunction = () => pageMeta("Sign in");

const MESSAGES = {
  ok: "A sign-in link is on its way to your email. It works for 10 minutes. Check your spam folder too.",
  invalid: "That does not look like an email address. Check it and try again.",
  limited: "Too many tries. Wait ten minutes, then try again.",
  failed: "The email could not be sent. Try again in a few minutes.",
};

export function loader({ request }: Route.LoaderArgs) {
  return { next: safeNext(new URL(request.url).searchParams.get("next")) };
}

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  return { message: MESSAGES[await requestLink(request, String(form.get("email") ?? ""), safeNext(form.get("next")))] };
}

export default function SignIn({ loaderData: { next }, actionData }: Route.ComponentProps) {
  return (
    <main className="narrow">
      <h1>Sign in</h1>
      <p>Enter your email and you will get a link that signs you in. There is no password.</p>
      <Form method="post" className="stack">
        {next && <input type="hidden" name="next" value={next} />}
        <label className="field">
          Email <input type="email" name="email" autoComplete="email" required />
        </label>
        <button className="button">Send me a link</button>
      </Form>
      <p className="hint">
        See <Link to="/privacy">what the site keeps about you</Link>.
      </p>
      {actionData && (
        <p role="status" className="notice">
          {actionData.message}
        </p>
      )}
    </main>
  );
}
