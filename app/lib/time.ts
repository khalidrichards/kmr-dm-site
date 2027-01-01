// Games run on US Eastern time. Forms use "2027-01-15T19:00"; the database uses seconds since 1970.
const ZONE = "America/New_York";

const parts = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});
const display = new Intl.DateTimeFormat("en-US", {
  timeZone: ZONE,
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
});

export function toLocalInput(seconds: number) {
  const part = Object.fromEntries(parts.formatToParts(seconds * 1000).map(({ type, value }) => [type, value]));
  return `${part.year}-${part.month}-${part.day}T${part.hour}:${part.minute}`;
}

/** Returns null for text that is not a date, or a time skipped when the clocks go forward. */
export function fromLocalInput(text: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text)) return null;
  const asUtc = Date.parse(`${text}:00Z`) / 1000;
  if (Number.isNaN(asUtc)) return null;
  // Eastern is 4 hours behind UTC in summer and 5 in winter. Trying 4 first
  // picks the earlier of the two when the clocks go back and a time repeats.
  for (const hours of [4, 5]) {
    const seconds = asUtc + hours * 3600;
    if (toLocalInput(seconds) === text) return seconds;
  }
  return null;
}

export const formatTime = (seconds: number) => display.format(seconds * 1000);

export function formatLength(minutes: number) {
  const hours = minutes / 60;
  return `${hours} ${hours === 1 ? "hour" : "hours"}`;
}
