// What a player's profile holds, and the rules about it. Nothing here touches the database.
export const PLAYER_EXPERIENCE = {
  new: "New to tabletop RPGs",
  some: "Played a few times",
  experienced: "Experienced",
} as const;
export const PLACES = {
  online: "Online",
  "in-person": "In person",
  anywhere: "Anywhere will do",
} as const;

export type Profile = {
  name: string;
  pronouns: string;
  bio: string;
  experience: keyof typeof PLAYER_EXPERIENCE | "";
  place: keyof typeof PLACES | "";
  wants_game_emails: 0 | 1;
};

export const LIMITS = { name: 60, pronouns: 40, bio: 1000 };

/** Reads the profile form. Problems are listed in words; the profile is null if there are any. */
export function readProfileForm(
  form: FormData,
): { profile: Profile; problems: null } | { profile: null; problems: string[] } {
  const text = (name: string) => String(form.get(name) ?? "").trim();
  const problems: string[] = [];
  const name = text("name");
  const pronouns = text("pronouns");
  const bio = text("bio");
  const experience = text("experience");
  const place = text("place");
  if (!name) problems.push("Add a display name.");
  if (name.length > LIMITS.name) problems.push(`Keep the display name to ${LIMITS.name} characters.`);
  if (pronouns.length > LIMITS.pronouns) problems.push(`Keep the pronouns to ${LIMITS.pronouns} characters.`);
  if (bio.length > LIMITS.bio) problems.push(`Keep the bio to ${LIMITS.bio} characters.`);
  if (!Object.hasOwn(PLAYER_EXPERIENCE, experience)) problems.push("Choose your experience level.");
  if (!Object.hasOwn(PLACES, place)) problems.push("Choose where you like to play.");
  if (problems.length > 0) return { profile: null, problems };
  return {
    problems: null,
    profile: {
      name,
      pronouns,
      bio,
      experience: experience as Profile["experience"],
      place: place as Profile["place"],
      wants_game_emails: form.has("wants_game_emails") ? 1 : 0,
    },
  };
}
