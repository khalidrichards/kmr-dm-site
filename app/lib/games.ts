// What a game is, and the rules about it. Nothing here touches the database.
import { fromLocalInput } from "./time.ts";

export const KINDS = { "one-shot": "One-shot", campaign: "Campaign" } as const;
export const EXPERIENCE = {
  any: "Any experience level",
  new: "New players especially welcome",
  some: "Some experience helpful",
  experienced: "Experienced players",
} as const;
export const STATUSES = {
  draft: "Draft",
  gauging: "Gauging interest",
  open: "Open for sign-up",
  closed: "Closed",
  finished: "Finished",
  cancelled: "Cancelled",
} as const;
export const MAX_SEATS = 6;

export type Kind = keyof typeof KINDS;
export type Experience = keyof typeof EXPERIENCE;
export type Status = keyof typeof STATUSES;
export type Session = { starts_at: number; minutes: number };

export type GameDetails = {
  title: string;
  kind: Kind;
  system: string;
  description: string;
  experience: Experience;
  content_warnings: string;
  cover_image_url: string;
  seats: number;
  location: string;
  sessions: Session[];
};

const NEXT: Record<Status, Status[]> = {
  draft: ["gauging", "open"],
  gauging: ["open", "draft", "cancelled"],
  open: ["closed", "gauging", "cancelled"],
  closed: ["open", "finished", "cancelled"],
  finished: ["closed"],
  cancelled: ["draft"],
};

export const nextStatuses = (status: Status) => NEXT[status];

/** Lists what stops a game from having a status. An empty list means it is fine. */
export function problemsWith(
  status: Status,
  game: Pick<GameDetails, "kind" | "system" | "description"> & { sessions: unknown[] },
) {
  const problems: string[] = [];
  if (status === "draft" || status === "cancelled") return problems;
  if (!game.description) problems.push("Add a description.");
  if (status === "gauging") return problems;
  if (game.sessions.length === 0) problems.push("Add at least one date and time.");
  if (!game.system) problems.push("Add the game system.");
  return problems;
}

/** Reads the admin form. Problems are listed in words; the game is null if there are any. */
export function readGameForm(form: FormData): { game: GameDetails; problems: null } | { game: null; problems: string[] } {
  const text = (name: string) => String(form.get(name) ?? "").trim();
  const problems: string[] = [];

  const title = text("title");
  if (!title) problems.push("Add a title.");
  const kind = text("kind");
  if (!Object.hasOwn(KINDS, kind)) problems.push("Choose one-shot or campaign.");
  const experience = text("experience");
  if (!Object.hasOwn(EXPERIENCE, experience)) problems.push("Choose an experience level.");
  const seats = Number(text("seats"));
  if (!Number.isInteger(seats) || seats < 1 || seats > MAX_SEATS) problems.push(`Seats must be 1 to ${MAX_SEATS}.`);
  const cover = text("cover_image_url");
  if (cover && !(URL.canParse(cover) && new URL(cover).protocol === "https:")) {
    problems.push("The cover image must be a link that starts with https://.");
  }

  const sessions: Session[] = [];
  const starts = form.getAll("starts_at").map(String);
  const hours = form.getAll("hours").map(String);
  starts.forEach((start, index) => {
    if (!start) return; // An unused row.
    const starts_at = fromLocalInput(start);
    const minutes = Math.round(Number(hours[index]) * 60);
    if (starts_at === null) problems.push(`Date ${index + 1} is not a real date and time.`);
    else if (!(minutes >= 30 && minutes <= 24 * 60)) problems.push(`Date ${index + 1} needs a length of 0.5 to 24 hours.`);
    else sessions.push({ starts_at, minutes });
  });
  sessions.sort((a, b) => a.starts_at - b.starts_at);
  if (kind === "one-shot" && sessions.length > 1) problems.push("A one-shot has only one date. Make it a campaign to add more.");

  if (problems.length > 0) return { game: null, problems };
  return {
    problems: null,
    game: {
      title,
      kind: kind as Kind,
      system: text("system"),
      description: text("description"),
      experience: experience as Experience,
      content_warnings: text("content_warnings"),
      cover_image_url: cover,
      seats,
      location: text("location"),
      sessions,
    },
  };
}
