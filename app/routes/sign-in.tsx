import { Form } from "react-router";
import { requestLink } from "../lib/auth.server";
import type { Route } from "./+types/sign-in";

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
    <main>
      <h1>Sign in</h1>
      <Form method="post">
        <label>
          Email <input type="email" name="email" autoComplete="email" required />
        </label>{" "}
        <button>Send me a link</button>
      </Form>
      {actionData && <p role="status">{actionData.message}</p>}
    </main>
  );
}
