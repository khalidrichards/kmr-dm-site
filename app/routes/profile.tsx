import { env } from "cloudflare:workers";
import { Form, Link, redirect } from "react-router";
import { Problems } from "../components/game-form";
import { requirePlayer, signOut } from "../lib/auth.server";
import { LIMITS, PLACES, PLAYER_EXPERIENCE, readProfileForm } from "../lib/profiles";
import { deletePlayer, getProfile, saveProfile } from "../lib/profiles.server";
import { getGame } from "../lib/games.server";
import { notify } from "../lib/notify.server";
import { getContacts, listMine, withdraw } from "../lib/signups.server";
import { pageMeta, safeNext } from "../lib/site";
import type { Route } from "./+types/profile";

export const meta: Route.MetaFunction = () => pageMeta("Profile");

export async function loader({ request }: Route.LoaderArgs) {
  const player = await requirePlayer(request);
  const [profile, games] = await Promise.all([getProfile(env.DB, player.id), listMine(env.DB, player.id)]);
  if (!profile) throw redirect("/sign-in");
  return {
    email: player.email,
    gamemaster: player.gamemaster,
    profile,
    games,
    next: safeNext(new URL(request.url).searchParams.get("next")),
  };
}

export async function action({ request }: Route.ActionArgs) {
  const player = await requirePlayer(request);
  const form = await request.formData();
  if (form.has("sign-out")) return redirect("/", { headers: { "set-cookie": await signOut(request) } });
  if (form.has("delete-account") && !player.gamemaster) {
    for (const { id, seat } of await listMine(env.DB, player.id)) {
      if (seat === "interested") continue;
      const promoted = await withdraw(env.DB, id, player.id);
      notify(request, "promoted", (await getGame(env.DB, id))!, await getContacts(env.DB, promoted));
    }
    const signedOut = await signOut(request);
    await deletePlayer(env.DB, player.id);
    return redirect("/", { headers: { "set-cookie": signedOut } });
  }
  const { profile, problems } = readProfileForm(form);
  if (problems) return { problems, saved: false };
  await saveProfile(env.DB, player.id, profile);
  const next = safeNext(form.get("next"));
  if (next) return redirect(next);
  return { problems: null, saved: true };
}

const PLACE_IN_GAME = { confirmed: "you have a seat", waitlisted: "on the waitlist", interested: "interested" };

export default function ProfilePage({ loaderData: { email, gamemaster, profile, games, next }, actionData }: Route.ComponentProps) {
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
      {games.length > 0 && (
        <section className="box">
          <strong>Your games</strong>
          <ul className="plain">
            {games.map((game) => (
              <li key={game.id}>
                <Link to={`/games/${game.id}`}>{game.title}</Link>, {PLACE_IN_GAME[game.seat]}
              </li>
            ))}
          </ul>
        </section>
      )}
      <Form method="post" className="stack">
        {next && <input type="hidden" name="next" value={next} />}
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
      {!gamemaster && (
        <details>
          <summary>Delete my account</summary>
          <p>This removes your profile and sign-ups for good, and gives up any seat you have.</p>
          <Form method="post">
            <button name="delete-account" value="yes" className="button outline">
              Delete for good
            </button>
          </Form>
        </details>
      )}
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
