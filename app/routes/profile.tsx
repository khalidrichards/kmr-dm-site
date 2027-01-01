import { env } from "cloudflare:workers";
import { Form, redirect } from "react-router";
import { Problems } from "../components/game-form";
import { requirePlayer, signOut } from "../lib/auth.server";
import { LIMITS, PLACES, PLAYER_EXPERIENCE, readProfileForm } from "../lib/profiles";
import { getProfile, saveProfile } from "../lib/profiles.server";
import { pageMeta } from "../lib/site";
import type { Route } from "./+types/profile";

export const meta: Route.MetaFunction = () => pageMeta("Profile");

export async function loader({ request }: Route.LoaderArgs) {
  const player = await requirePlayer(request);
  const profile = await getProfile(env.DB, player.id);
  if (!profile) throw redirect("/sign-in");
  return { email: player.email, profile };
}

export async function action({ request }: Route.ActionArgs) {
  const player = await requirePlayer(request);
  const form = await request.formData();
  if (form.has("sign-out")) return redirect("/", { headers: { "set-cookie": await signOut(request) } });
  const { profile, problems } = readProfileForm(form);
  if (problems) return { problems, saved: false };
  await saveProfile(env.DB, player.id, profile);
  return { problems: null, saved: true };
}

export default function ProfilePage({ loaderData: { email, profile }, actionData }: Route.ComponentProps) {
  return (
    <main className="narrow">
      <h1>{profile.name ? "Your profile" : "Set up your profile"}</h1>
      <p>You are signed in as {email}. Only Khalid can see your profile.</p>
      <Problems list={actionData?.problems} />
      {actionData?.saved && (
        <p role="status" className="notice">
          Saved.
        </p>
      )}
      <Form method="post" className="stack">
        <label className="field">
          Display name
          <input name="name" defaultValue={profile.name} required maxLength={LIMITS.name} autoComplete="nickname" />
        </label>
        <label className="field">
          Pronouns (optional)
          <input name="pronouns" defaultValue={profile.pronouns} maxLength={LIMITS.pronouns} placeholder="they/them" />
        </label>
        <Choice legend="Experience level" name="experience" options={PLAYER_EXPERIENCE} value={profile.experience} />
        <Choice legend="Where do you like to play?" name="place" options={PLACES} value={profile.place} />
        <label className="field">
          About you (optional)
          <textarea name="bio" defaultValue={profile.bio} rows={4} maxLength={LIMITS.bio} />
        </label>
        <label className="check">
          <input type="checkbox" name="wants_game_emails" defaultChecked={profile.wants_game_emails === 1} />
          Email me about new games
        </label>
        <button className="button">Save profile</button>
      </Form>
      <Form method="post">
        <button name="sign-out" value="yes" className="button outline">
          Sign out
        </button>
      </Form>
    </main>
  );
}

function Choice(props: { legend: string; name: string; options: Record<string, string>; value: string }) {
  return (
    <fieldset>
      <legend>{props.legend}</legend>
      <div className="radios">
        {Object.entries(props.options).map(([value, label]) => (
          <label key={value}>
            <input type="radio" name={props.name} value={value} defaultChecked={props.value === value} required /> {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
