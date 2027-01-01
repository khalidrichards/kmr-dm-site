import { Form } from "react-router";
import { requestLink } from "../lib/auth.server";
import { pageMeta } from "../lib/site";
import type { Route } from "./+types/sign-in";

export const meta: Route.MetaFunction = () => pageMeta("Sign in");

const MESSAGES = {
  ok: "If that address can sign in, a link is on its way.",
  invalid: "That does not look like an email address. Check it and try again.",
  limited: "Too many tries. Wait ten minutes, then try again.",
};

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  return { message: MESSAGES[await requestLink(request, String(form.get("email") ?? ""))] };
}

export default function SignIn({ actionData }: Route.ComponentProps) {
  return (
    <main className="narrow">
      <h1>Sign in</h1>
      <p>Enter your email and you will get a link that signs you in. There is no password.</p>
      <Form method="post" className="stack">
        <label className="field">
          Email <input type="email" name="email" autoComplete="email" required />
        </label>
        <button className="button">Send me a link</button>
      </Form>
      {actionData && (
        <p role="status" className="notice">
          {actionData.message}
        </p>
      )}
    </main>
  );
}
